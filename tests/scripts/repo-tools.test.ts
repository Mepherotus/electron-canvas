/**
 * @module tests/scripts/repo-tools.test.ts — Regression tests for the `repo-tools` MCP logic and the Goldfish guard.
 * @scope Tests `requireAllowlisted`, `parseGoldfishReport`, `quotaFromUserStatus`, every dispatch and complete action, `resolve_goldfish`, `restore_locks`, `graph_semantic`, the `debt-ledger` gate, `detectWorkerCheckpoint` (including ignoring Elephant's pre-dispatch `docs(<ID>):` commit), and `goldfishDecision` (including bounded brace globs, Claude own `tool-results` spills, `docs/CURRICULUM-GEOMETRIES.md`, `docs/llms.txt`, and `index.html`), in disposable repositories with a stub `language_server` and a fake ladder.
 * @anti-scope Must never reach a real Hub or start a real conversation: `home` always points at a temp directory holding the stub.
 * @invariants
 * - THE tests SHALL fail if a `claude-*` model is accepted, if the Hub token appears in any tool result, or if a dispatch runs without its pre-conditions.
 * - THE tests SHALL fail if `complete_worker` omits or passes the `debt-ledger` gate with open rows or parse failures, or if brace globs escape the searchable roots or reject safe single-level branches.
 * - THE tests SHALL fail if `complete_goldfish` passes with a missing audit, a violation, a breach, an unparsed finding, disagreeing counts or a mutant snippet the report does not quote.
 * - THE tests SHALL fail if `unverifiedCitations` misses a missing file, a line below 1 or past the end, or a misplaced quote, or flags a correct citation.
 * - THE tests SHALL fail if a multi-line snippet quoted in JSON-escaped form counts as missing, if a DEFER note misses its named phase, if a purge deletes a phase with a live lock, a running Worker or an open gate, or if `audit:export` does not follow a gate or a resolution.
 * - THE tests SHALL fail if the guard allows a forbidden path, another session's output or git history read while locked, or blocks anything while unlocked.
 * - THE tests SHALL fail if an operator's quota mark is lost to a Hub reading, if a viable lower tier is skipped, if a Glob's scope ignores its pattern, if an Antigravity write escapes the stage files, or if a guard error allows a call under a lock.
 * - THE tests SHALL fail if a Claude stage can open another stage's file, if the coordinator can review, write a stage file or start anything but the locked stages, if a `Stop` with a running stage writes the done marker, if shell quoting mangles the `--agents` JSON or the coordinator prompt, if an `/opus/i` model resolves to `'xhigh'` or `'max'` effort, if a missed Remote Control link fails a dispatch, or if a `429` burst marks a quota window.
 * - THE tests SHALL fail if a `low` or `exhausted` quota window dispatches without a decision, if a stopped dispatch locks, starts or deducts, if a launch deducts twice or a prompt deducts at all, or if either host's hook format stops denying.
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
import { auditHeaderSource } from '../../scripts/audit-headers.js';
import { parseStatuslineRateLimits, runStatusline, syncStatuslineQuota } from '../../scripts/claude-statusline-quota.mjs';
import { extractReferencedPhaseIds, parseLadder } from '../../scripts/ladder.js';
import { CONFIG, HOSTS, MODEL_ALLOWLIST, applyClaudeQuotaWindow, capClaudeEffort, changedSnippetLines, createRepoTools, defaultRegistry, demandFromText, detectRunningDshWeb, evaluatePoolQuota, evaluateQuotaApprovalGate, expandPhaseRefs, extractRemoteUrl, goldfishAgents, goldfishCoordinatorPrompt, isDshWebArgv, parseGoldfishReport, quotaFromClaudeHeaders, quotaFromUserStatus, rankModels, recordDispatchBurn, requireAllowlisted, resolveGoldfishEffort, resolveGoldfishStages, transcriptUsage, verifyLadderFirewall, verifyWorkerIntegrity, type LadderRun, type RepoTools } from '../../.agents/tools/repo-tools/src/core.mjs';
import { goldfishDecision, hookCall } from '../../scripts/goldfish-guard.mjs';
import { childEnv, makeTmpRepo, REPO_ROOT, type TmpRepo } from './helpers/tmpRepo.js';

const TOKEN = 'secret-csrf-token-value';
const ID = 'PX-1';
const REPORT = `# Report\n### G1-1 🟡 Major — a gap\nbody\n### G2-1 🟢 Nit — wording\n\nCounts: 0 🔴 Blocker | 1 🟡 Major | 1 🟢 Nit\n`;
const NIT_REPORT = '### G1-1 🟢 Nit — x\n\n0 🔴 Blocker | 0 🟡 Major | 1 🟢 Nit\n';

describe('requireAllowlisted', () => {
  it('accepts only allowlisted overrides, so agentapi never receives a Claude or dsh id', () => {
    expect(requireAllowlisted('gemini-3.8-flash-medium')).toBe('gemini-3.8-flash-medium');
    for (const model of ['claude-opus-5-6', 'claude-sonnet-5-6', 'deepseek-flash', 'gpt-oss-120b-medium']) expect(() => requireAllowlisted(model)).toThrow(/not allowlisted/);
  });
});

const SESSION_SPEC = 'Move src/ui/sessionController.ts to SimState and migrate tests/ui and tests/gpu/tier1-{fermi,conservation}.test.ts. Goldfish code-fit. Mutation Regression: GPU-ONLY-3.';
const PHYSICS_SPEC = 'Fix the Boris push in src/webgpu/stages/push.ts and the Poisson solve with Dirichlet boundary terms in WGSL, keeping Gauss conservation. Goldfish review.';
const pools = (claude5h: number, weekly: number) => {
  const registry = defaultRegistry();
  Object.assign(registry.quotaPools.claude_pro.window5h, { remainingPct: claude5h });
  Object.assign(registry.quotaPools.claude_pro.weekly, { remainingPct: weekly });
  return registry.quotaPools;
};
const goldfishMatch = (phaseId: string, text: string) => rankModels({ role: 'goldfish', demand: demandFromText({ phaseId, role: 'goldfish', text }), preferredHost: 'claude', elephantFamily: 'argon' });
const gate = (phaseId: string, text: string, claude5h: number, weekly: number, extra: object = {}) =>
  evaluateQuotaApprovalGate({ role: 'goldfish', phaseId, match: goldfishMatch(phaseId, text), pools: pools(claude5h, weekly), elephantFamily: 'argon', ...extra });

describe('model matcher', () => {
  it('does not over-provision: Sonnet beats Opus on a session phase, Opus beats Sonnet on physics', () => {
    expect(goldfishMatch('GPU-ONLY-4A', SESSION_SPEC).primaryMatch.id).toBe('claude-sonnet-5-6');
    expect(goldfishMatch('PHYS-0', PHYSICS_SPEC).primaryMatch.id).toBe('claude-opus-5-6');
  });

  it('classifies from the spec, not from test names, handoff notes or the Worker Contract', () => {
    const profile = (text: string, phaseId = 'PX-1') => demandFromText({ phaseId, role: 'worker', text }).profile;
    expect(profile(SESSION_SPEC)).toBe('session');
    expect(profile(`## Worker Contract\n\nMust not change the Boris push.\n\n---\n\n${SESSION_SPEC}`)).toBe('session');
    expect(profile(`${SESSION_SPEC}\n## Open Checkpoints / Notes\n* Boris was mentioned upstream.`)).toBe('session');
    expect(profile(PHYSICS_SPEC)).toBe('physics');
    expect(profile('edits src/ui/x.ts', 'PHYS-3')).toBe('physics');
    expect(profile('edits src/a.ts. G3 and G4 are skipped for this phase.')).toBe('light');
    expect(profile('edits scripts/ladder.ts only')).toBe('light');
  });

  it('keeps demand in [0.20, 0.95] and tag similarity at most 1', () => {
    const demand = demandFromText({ phaseId: 'PX-1', role: 'goldfish', text: SESSION_SPEC, hasMutants: true });
    for (const value of Object.values(demand.D) as number[]) expect(value >= 0.2 && value <= 0.95).toBe(true);
    const { fullScorecard } = rankModels({ role: 'goldfish', demand, preferredHost: 'claude' });
    for (const entry of fullScorecard) expect(entry.tagSimilarity).toBeLessThanOrEqual(1);
  });

  it('adds the diversity bonus only for a Goldfish of another family, and keeps all three hosts in the scorecard', () => {
    const demand = demandFromText({ phaseId: 'PX-1', role: 'goldfish', text: SESSION_SPEC });
    const { fullScorecard, primaryMatch } = rankModels({ role: 'goldfish', demand, preferredHost: 'antigravity', elephantFamily: 'claude' });
    expect(primaryMatch.host).toBe('antigravity');
    expect(new Set(fullScorecard.map((e: { host: string }) => e.host))).toEqual(new Set(['antigravity', 'claude', 'dsh']));
    expect(fullScorecard.find((e: { id: string }) => e.id === 'claude-opus-5-6').diversityBonus).toBe(0);
    expect(primaryMatch.diversityBonus).toBe(0.18);
    expect(rankModels({ role: 'worker', demand, preferredHost: 'claude', elephantFamily: 'argon' }).primaryMatch.diversityBonus).toBe(0);
  });
});

describe('quota evaluation', () => {
  const opus = CONFIG.modelCapabilities['claude-opus-5-6'];
  const pool = () => pools(100, 100).claude_pro;

  it('takes the worse window, and counts the burn this dispatch would add', () => {
    expect(evaluatePoolQuota(pool(), opus, 'goldfish')).toMatchObject({ effectiveState: 'normal', limitingWindows: [] });
    expect(evaluatePoolQuota(pools(90, 15).claude_pro, opus, 'goldfish')).toMatchObject({ window5hState: 'normal', weeklyState: 'low', effectiveState: 'low', limitingWindows: ['weekly'], compositeRemainingPct: 15 });
    expect(evaluatePoolQuota(pools(40, 100).claude_pro, opus, 'goldfish')).toMatchObject({ window5hState: 'low' });
    expect(evaluatePoolQuota(pools(10, 100).claude_pro, opus, 'goldfish')).toMatchObject({ window5hState: 'exhausted' });
    const sticky = pool();
    sticky.weekly.state = 'low';
    expect(evaluatePoolQuota(sticky, opus, 'goldfish').weeklyState).toBe('low');
  });

  it('resets one window at its resetsAt and leaves the other alone', () => {
    const now = Date.parse('2026-11-07T12:00:00Z');
    const split = pools(0, 10).claude_pro;
    split.window5h.state = 'exhausted';
    split.window5h.resetsAt = '2026-11-07T11:00:00Z';
    split.weekly.resetsAt = '2026-11-08T00:00:00Z';
    expect(evaluatePoolQuota(split, opus, 'goldfish', now)).toMatchObject({ window5hState: 'normal', weeklyState: 'low' });
  });

  it('deducts once per dispatchId, and starts each reset clock at the first deduction', () => {
    const registry = defaultRegistry();
    const now = Date.parse('2026-11-07T12:00:00Z');
    const entry = { dispatchId: 'PX-1:goldfish:STAGE_2:0', modelId: 'claude-sonnet-5-6', role: 'goldfish' as const, now };
    expect(recordDispatchBurn(registry, entry)).toBe(true);
    expect(recordDispatchBurn(registry, entry)).toBe(false);
    expect(registry.quotaPools.claude_pro.window5h).toMatchObject({ remainingPct: 91.5, resetsAt: '2026-11-07T17:00:00.000Z' });
    expect(registry.quotaPools.claude_pro.weekly).toMatchObject({ remainingPct: 98.2, resetsAt: '2026-11-14T12:00:00.000Z' });
  });
});

describe('quota approval gate', () => {
  it('Case 1 and 2: dispatches automatically with quota in hand', () => {
    expect(gate('GPU-ONLY-4A', SESSION_SPEC, 85, 80)).toMatchObject({ allowed: true, decision: 'automatic', selected: { id: 'claude-sonnet-5-6' } });
    expect(gate('PHYS-0', PHYSICS_SPEC, 85, 80)).toMatchObject({ allowed: true, decision: 'automatic', selected: { id: 'claude-opus-5-6' } });
  });

  it('Case 3: stops on the weekly window despite a full 5h window', () => {
    expect(gate('PHYS-0', PHYSICS_SPEC, 90, 15)).toMatchObject({
      allowed: false,
      payload: {
        dispatched: false,
        status: 'QUOTA_APPROVAL_REQUIRED',
        requiresOperatorApproval: true,
        limitingWindows: ['weekly'],
        options: { downgrade: { model: 'claude-sonnet-5-6', viable: true }, switchProvider: { model: 'gemini-4-carbon-high', viable: true, homoModelWarning: true }, forcePrimary: { viable: true } },
      },
    });
  });

  it('Case 4: stops on the 5h window, with no downgrade and no forcing an exhausted window', () => {
    expect(gate('GPU-ONLY-4A', SESSION_SPEC, 0, 50)).toMatchObject({
      allowed: false,
      payload: { limitingWindows: ['window5h'], options: { downgrade: { model: null, viable: false }, switchProvider: { quotaPool: 'antigravity_ultra', viable: true }, forcePrimary: { viable: false } } },
    });
  });

  it('resumes on a confirmed decision and refuses one that is not viable', () => {
    expect(gate('PHYS-0', PHYSICS_SPEC, 90, 15, { confirmQuotaDecision: 'downgrade' })).toMatchObject({ allowed: true, decision: 'downgrade', selected: { id: 'claude-sonnet-5-6' } });
    expect(gate('PHYS-0', PHYSICS_SPEC, 90, 15, { confirmQuotaDecision: 'force_primary' })).toMatchObject({ allowed: true, selected: { id: 'claude-opus-5-6' } });
    expect(gate('PHYS-0', PHYSICS_SPEC, 90, 15, { approvedModel: 'gemini-3.8-flash-high' })).toMatchObject({ allowed: true, decision: 'approved_model', selected: { id: 'gemini-3.8-flash-high' } });
    expect(() => gate('GPU-ONLY-4A', SESSION_SPEC, 0, 50, { confirmQuotaDecision: 'force_primary' })).toThrow(/not viable/);
    expect(() => gate('GPU-ONLY-4A', SESSION_SPEC, 0, 50, { confirmQuotaDecision: 'downgrade' })).toThrow(/not viable/);
    expect(() => gate('GPU-ONLY-4A', SESSION_SPEC, 0, 50, { approvedModel: 'claude-sonnet-5-6' })).toThrow(/no quota left/);
  });

  it('offers no switch when the other provider has less quota', () => {
    const lowOther = pools(30, 30);
    lowOther.antigravity_ultra.weekly.remainingPct = 10;
    const res = evaluateQuotaApprovalGate({ role: 'goldfish', phaseId: 'PHYS-0', match: goldfishMatch('PHYS-0', PHYSICS_SPEC), pools: lowOther, elephantFamily: 'argon' });
    expect(res.payload.options.switchProvider).toMatchObject({ model: null, viable: false });
  });

  it('offers the first lower tier that still fits, not only the next one down', () => {
    const match = rankModels({ role: 'goldfish', demand: demandFromText({ phaseId: 'PHYS-0', role: 'goldfish', text: PHYSICS_SPEC }), preferredHost: 'antigravity', elephantFamily: 'claude' });
    expect(match.primaryMatch.id).toBe('gemini-4-carbon-high');
    const tight = pools(100, 100);
    tight.antigravity_ultra.window5h.remainingPct = 0.4;
    const res = evaluateQuotaApprovalGate({ role: 'goldfish', phaseId: 'PHYS-0', match, pools: tight, elephantFamily: 'claude' });
    expect(res.payload.options.downgrade).toMatchObject({ model: 'gemini-3.8-flash-medium', viable: true });
    tight.antigravity_ultra.window5h.remainingPct = 0.1;
    const none = evaluateQuotaApprovalGate({ role: 'goldfish', phaseId: 'PHYS-0', match, pools: tight, elephantFamily: 'claude' });
    expect(none.payload.options.downgrade).toMatchObject({ viable: false, state: 'exhausted' });
  });

  it('gives a Goldfish far longer than a real review took, and the lock longer still', () => {
    expect(CONFIG.goldfishTimeoutSeconds * 1000).toBeGreaterThan(30 * 60_000);
    expect(CONFIG.goldfishLockTtlMs).toBeGreaterThan(CONFIG.goldfishTimeoutSeconds * 1000);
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

  it('reads the bullet form a coordinator may write, and ignores a finding id in prose', () => {
    const text = '- **G1-1 🟡 Major — a gap**\n- **G2-1 🟢 Nit — wording**\nSee `G1-1` above, and - G2-1 too.\n';
    expect(parseGoldfishReport(text).findings).toEqual([{ id: 'G1-1', severity: 'Major' }, { id: 'G2-1', severity: 'Nit' }]);
  });

  it('compares the last declared counts with the findings, and treats none as a mismatch', () => {
    expect(parseGoldfishReport(REPORT)).toMatchObject({ declared: { Blocker: 0, Major: 1, Nit: 1 }, countsMatch: true });
    expect(parseGoldfishReport('### G1-1 🟢 Nit — x\n')).toMatchObject({ declared: null, countsMatch: false });
    expect(parseGoldfishReport('1 Blocker, 0 Major, 0 Nit\n### G1-1 🟢 Nit — x\n0 Blockers | 2 Majors | 6 Nits\n')).toMatchObject({ declared: { Major: 2, Nit: 6 }, countsMatch: false });
  });
});

describe('quotaFromUserStatus', () => {
  it('keeps only allowlisted models', () => {
    const status = { userStatus: { cascadeModelConfigData: { clientModelConfigs: [
      { label: 'Gemini 4 Argon (High)', quotaInfo: { remainingFraction: 0.5, resetTime: 'T' } },
      { label: 'Gemini 3.8 Flash (Medium)', quotaInfo: { remainingFraction: 1 } },
      { label: 'Claude Opus 5.6 (High)', quotaInfo: { remainingFraction: 1 } },
    ] } } };
    expect(quotaFromUserStatus(status)).toEqual([
      { model: 'gemini-4-argon-high', remainingFraction: 0.5, resetTime: 'T' },
      { model: 'gemini-3.8-flash-medium', remainingFraction: 1, resetTime: null },
    ]);
  });
});

interface Env {
  spawned: string[];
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

  const setup = (opts: { hub?: boolean; port?: number; mutationGate?: string; debtGate?: string; exporter?: boolean; isGoldfishSessionAlive?: (id: string) => boolean; readGoldfishPane?: (tmuxSession: string) => string | null; isDshWebRunning?: () => boolean | { running: boolean; pid?: number | null }; fetchImpl?: typeof fetch; env?: Record<string, string | undefined> } = {}): Env => {
    const r = makeTmpRepo({ scripts: ['scripts/goldfish-guard.mjs', ...(opts.exporter ? ['scripts/export-audit-artifacts.mjs'] : [])], files: { 'src/a.ts': 'export const a = 1;\n', 'docs/logs/GOLDFISH-LOG.md': '# Log\n', 'docs/logs/WORKER-LOG.md': '# Log\n' } });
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
      return {
        ok: true,
        status: 0,
        output: args[0] === 'mutation-gate'
          ? (opts.mutationGate ?? '{"required":false,"failures":[]}')
          : args[0] === 'debt-gate'
            ? (opts.debtGate ?? '{"open":[],"failures":[]}')
            : 'ok',
      };
    };
    const spawned: string[] = [];
    return {
      r,
      home: h,
      calls,
      stubLog,
      spawned,
      tools: createRepoTools({
        root: r.root,
        home: h,
        runLadder,
        spawnDetached: (command) => spawned.push(command),
        conversationPollMs: 300,
        env: opts.env ?? {},
        ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}),
        ...(opts.isGoldfishSessionAlive ? { isGoldfishSessionAlive: opts.isGoldfishSessionAlive } : {}),
        ...(opts.readGoldfishPane ? { readGoldfishPane: opts.readGoldfishPane } : {}),
        ...(opts.isDshWebRunning ? { isDshWebRunning: opts.isDshWebRunning } : {}),
      }),
      tmp: (name) => join(r.root, '.agent/tmp', name),
    };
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
    expect(res).toMatchObject({ mode: 'desktop', model: 'gemini-helium-xhigh', conversationId: 'abc-123', lockActive: true });
    expect(JSON.stringify(res)).not.toContain(TOKEN);
    const [call] = stubCalls(e);
    expect(call).toMatch(/^http:\/\/127\.0\.0\.1:1\|agentapi new-conversation --model=gemini-helium-xhigh --title=Goldfish PX-1 -- Review phase PX-1/);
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
    await expect(dispatch(e, { model: 'claude-opus-5-6-high' })).rejects.toThrow(/not allowlisted/);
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
      e.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, NIT_REPORT);
      e.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ passed: false, auditClean: false, requiresOperatorApproval: true });
    });

    it('fails closed on a denied call and on an unparsed heading', async () => {
      const denied = setup();
      await dispatch(denied);
      denied.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${JSON.stringify({ decision: 'deny', tool: 'read_file', rule: 'forbidden-path', args: '{}' })}\n`);
      denied.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, NIT_REPORT);
      denied.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      const res = await denied.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
      expect(res).toMatchObject({ passed: false, violations: [{ rule: 'forbidden-path' }], breaches: [] });
      const unparsed = await finishGoldfish(setup(), '### G1-1 — no severity\n');
      expect(unparsed).toMatchObject({ passed: false, unparsed: 1, requiresOperatorApproval: true });
    });

    it('fails closed when the findings are absent from the parse or the counts disagree', async () => {
      const report = '### Stage\nprose only\n\n0 🔴 Blocker | 2 🟡 Major | 6 🟢 Nit\n';
      await expect(finishGoldfish(setup(), report)).resolves.toMatchObject({ passed: false, countsMatch: false, findings: [], requiresOperatorApproval: true });
    });

    it('records an allowed call on a forbidden path as a breach, and an unreadable audit line too', async () => {
      const e = setup();
      await dispatch(e);
      const rows = [
        JSON.stringify({ decision: 'allow', tool: 'read_file', conversationId: 'c1', args: JSON.stringify({ Path: 'docs/IMPLEMENTATION-LADDER.md' }) }),
        JSON.stringify({ decision: 'allow', tool: 'invoke_subagent', conversationId: 'c1', args: JSON.stringify({ Prompt: 'Never open docs/IMPLEMENTATION-LADDER.md' }) }),
        '{not json',
      ];
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${rows.join('\n')}\n`);
      e.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, NIT_REPORT);
      e.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      const res = await e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
      expect(res.breaches).toHaveLength(2);
      expect(res.breaches[0]).toMatchObject({ tool: 'read_file' });
    });

    it('fails closed when a mutant snippet is not quoted verbatim', async () => {
      const e = setup();
      e.r.write(`docs/audits/${ID}-mutants.json`, JSON.stringify({ mutants: [{ id: 'M1', originalSnippet: 'const a = 1;' }, { id: 'M2', originalSnippet: 'const b = 2;' }] }));
      const res = await finishGoldfish(e, `### G1-1 🟢 Nit — x\n\`const a = 1;\`\n\n0 🔴 Blocker | 0 🟡 Major | 1 🟢 Nit\n`);
      expect(res).toMatchObject({ passed: false, missingSnippets: ['M2'], requiresOperatorApproval: true });
    });

    it('accepts a multi-line snippet quoted raw or JSON-escaped, and still names one quoted in neither form', async () => {
      const e = setup();
      e.r.write(`docs/audits/${ID}-mutants.json`, JSON.stringify({ mutants: [{ id: 'M1', originalSnippet: 'a();\nb();' }, { id: 'M2', originalSnippet: 'c();\r\nd();' }, { id: 'M3', originalSnippet: 'e();\nf();' }, { id: 'M4', originalSnippet: 'g();\nh();' }] }));
      const res = await finishGoldfish(e, `### G1-1 🟢 Nit — x\n"originalSnippet": "a();\\nb();"\n"originalSnippet": "c();\\nd();"\n\`\`\`\ne();\nf();\n\`\`\`\n\n0 🔴 Blocker | 0 🟡 Major | 1 🟢 Nit\n`);
      expect(res).toMatchObject({ missingSnippets: ['M4'] });
    });

    it('unescapes Markdown table pipe escapes (\\|) when checking missingSnippets', async () => {
      const e = setup();
      e.r.write(`docs/audits/${ID}-mutants.json`, JSON.stringify({
        mutants: [
          { id: 'M1', originalSnippet: '  if (e.bound == 1u || e.bound == 0u) {' },
          { id: 'M2', originalSnippet: '  if (v.a) flags |= F1;\n  if (v.b) flags |= F2;' },
          { id: 'M3', originalSnippet: 'unquoted_symbol();' },
        ],
      }));
      const report = [
        '### G1-1 🟢 Nit — table',
        '| ID | Snippet |',
        '|---|---|',
        '| M1 | `  if (e.bound == 1u \\|\\| e.bound == 0u) {` |',
        '| M2 | `  if (v.a) flags \\|= F1;\\n  if (v.b) flags \\|= F2;` |',
        '',
        '0 🔴 Blocker | 0 🟡 Major | 1 🟢 Nit',
        '',
      ].join('\n');
      const res = await finishGoldfish(e, report);
      expect(res).toMatchObject({ missingSnippets: ['M3'] });
    });

    it('does not misclassify an allowed Grep audit line truncated before glob on docs/audits as a breach, while still flagging forbidden paths and non-narrowable roots', async () => {
      const e = setup();
      await dispatch(e);
      const auditsPath = join(e.r.root, 'docs/audits');
      const forbiddenPath = join(e.r.root, 'docs/IMPLEMENTATION-LADDER.md');
      const nonNarrowablePath = join(e.r.root, 'docs/logs');
      const truncatedAuditsGrep = `{"pattern":"\\"originalSnippet\\": \\".*(${'a'.repeat(420)})","path":${JSON.stringify(auditsPath)}`;
      const truncatedForbiddenGrep = `{"pattern":"x","path":${JSON.stringify(forbiddenPath)}`;
      const truncatedLogsGrep = `{"pattern":"x","path":${JSON.stringify(nonNarrowablePath)}`;
      const rows = [
        JSON.stringify({ decision: 'allow', tool: 'Grep', conversationId: 'c1', args: truncatedAuditsGrep }),
        JSON.stringify({ decision: 'allow', tool: 'Grep', conversationId: 'c1', args: truncatedForbiddenGrep }),
        JSON.stringify({ decision: 'allow', tool: 'Grep', conversationId: 'c1', args: truncatedLogsGrep }),
      ];
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${rows.join('\n')}\n`);
      e.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, NIT_REPORT);
      e.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      const res = await e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
      expect(res.breaches).toHaveLength(2);
      expect(res.breaches.every((b: { args: string }) => !b.args.includes('docs/audits'))).toBe(true);
    });

    describe('unverifiedCitations', () => {
      const report = (evidence: string): string => `### G1-1 🟢 Nit — x\n- **Slice location:** \`src/a.ts:999\`\n- **Evidence:** ${evidence}\n- **Why it matters:** see \`src/a.ts:999\`\n\n0 🔴 Blocker | 0 🟡 Major | 1 🟢 Nit\n`;
      const setupWithThreeLines = () => {
        const e = setup();
        e.r.write('src/b.ts', 'one\ntwo\nthree\n');
        return e;
      };

      it('accepts a right line and quote, nearby lines, and citations of regenerated .agent files', async () => {
        const e = setup();
        e.r.write('src/b.ts', 'line one\nconst target = 1;\nline three\n');
        const res = await finishGoldfish(e, report('`src/b.ts:2` — `const target = 1;`, `src/b.ts:2-3` and `.agent/tmp/phase-PX-1-slice.md:999`'));
        expect(res).toMatchObject({ unverifiedCitations: [], passed: true });
        const near = await finishGoldfish(setup(), report('`src/a.ts:1`'));
        expect(near).toMatchObject({ unverifiedCitations: [] });
      });

      it('flags a missing file, a line past the end and a quote that is not there, in Evidence only', async () => {
        const e = setup();
        e.r.write('src/b.ts', `${'filler\n'.repeat(20)}const target = 1;\n`);
        const res = await finishGoldfish(e, report('`src/gone.ts:1`\n  - `src/b.ts:999`\n  - `src/b.ts:5` — `const target = 1;`\n  - `src/b.ts:21` — `invented(code)`'));
        expect(res.unverifiedCitations).toEqual([
          { finding: 'G1-1', citation: 'src/gone.ts:1', reason: 'missing-file' },
          { finding: 'G1-1', citation: 'src/b.ts:999', reason: 'line-out-of-range' },
          { finding: 'G1-1', citation: 'src/b.ts:5', reason: 'quote-not-at-line' },
          { finding: 'G1-1', citation: 'src/b.ts:21', reason: 'quote-not-at-line' },
        ]);
        expect(res).toMatchObject({ passed: false, requiresOperatorApproval: true });
      });

      it('checks a citation with no quote and no backticks, and every line of a list or range', async () => {
        const e = setup();
        e.r.write('src/b.ts', 'one\ntwo\nthree\n');
        const res = await finishGoldfish(e, report('src/gone.ts:1, src/b.ts:2 fine, src/b.ts:999 bare, `src/b.ts:1, 2, 998`, `src/b.ts:2-997`'));
        expect(res.unverifiedCitations).toEqual([
          { finding: 'G1-1', citation: 'src/gone.ts:1', reason: 'missing-file' },
          { finding: 'G1-1', citation: 'src/b.ts:999', reason: 'line-out-of-range' },
          { finding: 'G1-1', citation: 'src/b.ts:1', reason: 'line-out-of-range' },
          { finding: 'G1-1', citation: 'src/b.ts:2', reason: 'line-out-of-range' },
        ]);
      });

      it('holds every unquoted line to 1 <= line <= lineCount, not counting the newline after the last line', async () => {
        const e = setup();
        e.r.write('src/b.ts', 'one\ntwo\nthree\n');
        const res = await finishGoldfish(e, report('`src/b.ts:3` fine, `src/b.ts:0` low, `src/c.ts:7`'));
        expect(res.unverifiedCitations).toEqual([
          { finding: 'G1-1', citation: 'src/b.ts:0', reason: 'line-out-of-range' },
          { finding: 'G1-1', citation: 'src/c.ts:7', reason: 'missing-file' },
        ]);
        const past = await finishGoldfish(setupWithThreeLines(), report('`src/b.ts:4`'));
        expect(past.unverifiedCitations).toEqual([{ finding: 'G1-1', citation: 'src/b.ts:4', reason: 'line-out-of-range' }]);
      });

      it('holds the Worker until the operator approves', async () => {
        const e = setup();
        await finishGoldfish(e, report('`src/gone.ts:1`'));
        const resolve = (operatorApproved: boolean) => e.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, operatorApproved, resolutions: [{ finding: 'G1-1', decision: 'FIX', note: 'x' }] });
        await expect(resolve(false)).resolves.toMatchObject({ requiresOperatorApproval: true });
        const held = await e.tools.ladderAction({ action: 'dispatch_worker', phaseId: ID });
        expect(held.blockers.join(' ')).toMatch(/Evidence citation/);
        await resolve(true);
        await expect(e.tools.ladderAction({ action: 'dispatch_worker', phaseId: ID })).resolves.toMatchObject({ dispatched: true });
      });

      it('handles straight/curly quotes outside or inside backticks, unicode ellipsis, quote-prefixed source lines, and rejects empty "" quotes', async () => {
        const e = setup();
        e.r.write('src/b.ts', '{\n  "scripts": {\n  const target = 1;\n}\n');
        const valid = await finishGoldfish(
          e,
          report([
            '`src/b.ts:3` — "`const target = 1;`"',
            '`src/b.ts:3` — “`const target = 1;`”',
            '`src/b.ts:3` — \'`const target = 1;`\'',
            '`src/b.ts:3` — ‘`const target = 1;`’',
            '`src/b.ts:3` — `"const target = 1;"`',
            '`src/b.ts:3` — `‘const target = 1;’`',
            '`src/b.ts:3` — "const target = 1;"',
            '`src/b.ts:3` — “const target = 1;”',
            '`src/b.ts:3` — \'const target = 1;\'',
            '`src/b.ts:3` — ‘const target = 1;’',
            '`src/b.ts:3` — `const tar…`',
            '`src/b.ts:3` — "const tar…"',
            '`src/b.ts:2` — `"scripts": {`',
            '`src/b.ts:2` — `""scripts": {"`',
          ].join(', ')),
        );
        expect(valid.unverifiedCitations).toEqual([]);

        const invalid = await finishGoldfish(
          setup(),
          report('`src/a.ts:1` — `""`, `src/a.ts:1` — "", `src/a.ts:1` — “”, `src/a.ts:1` — `...`, `src/a.ts:1` — "wrong line"'),
        );
        expect(invalid.unverifiedCitations).toHaveLength(5);
        expect((invalid.unverifiedCitations as { reason: string }[]).every((c) => c.reason === 'quote-not-at-line')).toBe(true);
      });
    });

    it('refreshes the review export after the gate and after the resolution, and regenerates the slice for the second', async () => {
      const e = setup({ exporter: true });
      e.r.write('.agent/tmp/px-1-external-review.md', 'delta brief\n');
      const gate = await finishGoldfish(e);
      expect(gate.auditExport).toMatchObject({ ok: true });
      const digest = (): string => readFileSync(join(e.r.root, 'artifacts/audit/review/AUDIT-REVIEW-LATEST.md'), 'utf8');
      expect(digest()).toContain('Phase: PX-1');
      expect(digest()).toContain('delta brief');
      expect(digest()).toContain('### G1-1 🟡 Major — a gap');

      const before = e.calls.length;
      const resolved = await e.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision: 'FIX', note: 'done' }] });
      expect(resolved.auditExport).toMatchObject({ ok: true });
      expect(e.calls.slice(before).map((c) => c[0])).toEqual(['note', 'export-slice']);
      expect(JSON.parse(readFileSync(e.tmp(`phase-${ID}-goldfish-resolution.json`), 'utf8'))).not.toHaveProperty('auditExport');
    });

    it('reports a failed export without changing the gate, and skips it where no exporter exists', async () => {
      const failing = setup({ exporter: true });
      failing.r.write('scripts/export-audit-artifacts.mjs', 'process.exit(3);\n');
      await expect(finishGoldfish(failing, NIT_REPORT)).resolves.toMatchObject({ status: 'complete', auditExport: { ok: false } });
      expect(existsSync(failing.tmp(`phase-${ID}-goldfish-gate.json`))).toBe(true);
      expect(await finishGoldfish(setup(), NIT_REPORT)).not.toHaveProperty('auditExport');
    });

    it('recomputes the gate from the ledger after the lock is gone, and refuses with no dispatch', async () => {
      const e = setup();
      await finishGoldfish(e, '### G1-1 🟢 Nit — x\n');
      expect(existsSync(e.tmp('goldfish-lock.json'))).toBe(false);
      e.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, NIT_REPORT);
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ status: 'complete', countsMatch: true, passed: true });
      await expect(setup().tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).rejects.toThrow(/No Goldfish dispatch/);
    });

    it('joins stage files byte for byte, totals them and checks each stage', async () => {
      const e = setup();
      await dispatch(e);
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${JSON.stringify({ decision: 'allow', tool: 'read_file', args: '{}' })}\n`);
      e.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      const g1 = '# G1\n### G1-1 🟡 Major — a\n\n0 🔴 Blocker | 1 🟡 Major | 0 🟢 Nit';
      const g2 = '# G2\n### G2-1 🟢 Nit — b\n\n0 🔴 Blocker | 0 🟡 Major | 1 🟢 Nit';
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-G2.md`, `${g2}\n`);
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ status: 'not_ready', lockActive: true });
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-G1.md`, `${g1}\n`);
      const res = await e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
      expect(res).toMatchObject({ status: 'complete', stages: ['G1', 'G2'], countsMatch: true, counts: { Major: 1, Nit: 1 } });
      const joined = readFileSync(e.tmp(`phase-${ID}-goldfish.md`), 'utf8');
      expect(joined.indexOf(g1)).toBeLessThan(joined.indexOf(g2));
      expect(joined).toContain(g1);
      expect(joined).toContain('Total: 0 🔴 Blocker | 1 🟡 Major | 1 🟢 Nit');
    });

    it('fails a stage whose own declared counts disagree, even though the joined total is computed', async () => {
      const e = setup();
      await dispatch(e);
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${JSON.stringify({ decision: 'allow', tool: 'read_file', args: '{}' })}\n`);
      e.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-G1.md`, '### G1-1 🟡 Major — a\n\n0 🔴 Blocker | 0 🟡 Major | 0 🟢 Nit\n');
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-G2.md`, '0 🔴 Blocker | 0 🟡 Major | 0 🟢 Nit\n');
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ passed: false, countsMatch: false });
    });
  });

  describe('resolve_goldfish and dispatch_worker', () => {
    const resolve = (e: Env, decision: string, extra: object = {}, note = decision === 'REJECT' ? 'src/a.ts:1 already handled' : 'done') =>
      e.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision, note }], ...extra });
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

    it('records a FIX with a ladder note, then dispatches on Neon High for a standard WebGPU handoff', async () => {
      const e = setup();
      await finishGoldfish(e);
      await expect(resolve(e, 'FIX')).resolves.toMatchObject({ requiresOperatorApproval: false });
      expect(e.calls).toContainEqual(['note', ID, 'Goldfish resolved: FIX G1-1']);
      await expect(worker(e)).resolves.toMatchObject({ dispatched: true, mode: 'desktop', model: 'gemini-4-neon-high' });
      expect(e.calls.map((c) => c[0])).toContain('handoff');
    });

    it('holds a REJECT or DEFER until the operator approves, and does not duplicate the resolution note on the approval call', async () => {
      const e = setup();
      await finishGoldfish(e);
      const before = e.calls.length;
      await expect(resolve(e, 'REJECT')).resolves.toMatchObject({ requiresOperatorApproval: true });
      const held = await worker(e);
      expect(held.blockers.join(' ')).toMatch(/needs operator approval/);
      await resolve(e, 'REJECT', { operatorApproved: true });
      expect(e.calls.slice(before).filter((c) => c[0] === 'note')).toEqual([
        ['note', ID, 'Goldfish resolved: REJECT G1-1: src/a.ts:1 already handled'],
      ]);
      await expect(worker(e)).resolves.toMatchObject({ dispatched: true });
    });

    it('writes one consolidated note, keeps every REJECT reason and gives a DEFER its own note', async () => {
      const e = setup();
      await finishGoldfish(e, `### G1-1 🟡 Major — a\n### G1-2 🟢 Nit — b\n### G2-1 🟢 Nit — c\n### G3-1 🟢 Nit — d\n\n0 🔴 Blocker | 1 🟡 Major | 3 🟢 Nit\n`);
      const before = e.calls.length;
      const res = await e.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, operatorApproved: true, resolutions: [
        { finding: 'G1-1', decision: 'FIX', note: 'one' },
        { finding: 'G1-2', decision: 'FIX', note: 'two' },
        { finding: 'G2-1', decision: 'REJECT', note: 'a duplicate' },
        { finding: 'G3-1', decision: 'DEFER', note: 'for PX-2' },
      ] });
      expect(e.calls.slice(before)).toEqual([
        ['note', ID, 'Goldfish G3-1 Nit DEFER: for PX-2'],
        ['note', ID, 'Goldfish resolved: FIX G1-1, G1-2; REJECT G2-1: a duplicate'],
      ]);
      expect(res.resolutions[0]).toMatchObject({ finding: 'G1-1', severity: 'Major', note: 'one' });
      expect(JSON.parse(readFileSync(e.tmp(`phase-${ID}-goldfish-resolution.json`), 'utf8')).resolutions).toHaveLength(4);
    });

    it('sends a DEFER note to its named phase, by either field, and keeps the reviewed phase as the default', async () => {
      const e = setup();
      e.r.write(`docs/ladder/phases/${ID}.md`, `## Phase \`${ID}\`: A\n\n* **Status:** READY\n`);
      e.r.write('docs/ladder/phases/PX-2.md', `## Phase \`PX-2\`: B\n\n* **Status:** BLOCKED\n`);
      await finishGoldfish(e, `### G1-1 🟢 Nit — a\n### G1-2 🟢 Nit — b\n### G2-1 🟢 Nit — c\n\n0 🔴 Blocker | 0 🟡 Major | 3 🟢 Nit\n`);
      const before = e.calls.length;
      const res = await e.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, operatorApproved: true, resolutions: [
        { finding: 'G1-1', decision: 'DEFER', note: 'by target', targetPhase: 'PX-2' },
        { finding: 'G1-2', decision: 'DEFER', note: 'by alias', deferTo: 'PX-2' },
        { finding: 'G2-1', decision: 'DEFER', note: 'stays here' },
      ] });
      expect(e.calls.slice(before)).toEqual([
        ['note', 'PX-2', `Goldfish G1-1 Nit DEFER from ${ID}: by target`],
        ['note', 'PX-2', `Goldfish G1-2 Nit DEFER from ${ID}: by alias`],
        ['note', ID, 'Goldfish G2-1 Nit DEFER: stays here'],
      ]);
      expect(res.resolutions[0]).toMatchObject({ targetPhase: 'PX-2' });
    });

    it('refuses a DEFER to a phase the ladder does not hold, before writing any note', async () => {
      const e = setup();
      e.r.write(`docs/ladder/phases/${ID}.md`, `## Phase \`${ID}\`: A\n\n* **Status:** READY\n`);
      await finishGoldfish(e, NIT_REPORT);
      const before = e.calls.length;
      await expect(e.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, operatorApproved: true, resolutions: [{ finding: 'G1-1', decision: 'DEFER', note: 'x', targetPhase: 'PX-9' }] })).rejects.toThrow(/PX-9 is not in the ladder/);
      expect(e.calls.slice(before)).toEqual([]);
    });

    it('rejects an unknown finding or decision', async () => {
      const e = setup();
      await finishGoldfish(e);
      await expect(e.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G9-9', decision: 'FIX', note: 'x' }] })).rejects.toThrow(/not a finding/);
      await expect(resolve(e, 'ACCEPT')).rejects.toThrow(/must be FIX, DEFER or REJECT/);
    });

    it('holds a denied call until the operator approves, and never clears a breach', async () => {
      const finish = async (row: object): Promise<Env> => {
        const e = setup();
        await dispatch(e);
        e.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${JSON.stringify(row)}\n`);
        e.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, REPORT);
        e.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
        await e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
        return e;
      };
      const denied = await finish({ decision: 'deny', tool: 'read_file', rule: 'forbidden-path', args: '{}' });
      await expect(resolve(denied, 'FIX')).resolves.toMatchObject({ requiresOperatorApproval: true, operatorApproved: false });
      expect((await worker(denied)).blockers.join(' ')).toMatch(/Denied calls .* need operator approval/);
      await resolve(denied, 'FIX', { operatorApproved: true });
      await expect(worker(denied)).resolves.toMatchObject({ dispatched: true });
      const breach = await finish({ decision: 'allow', tool: 'read_file', args: JSON.stringify({ Path: 'docs/logs/ELEPHANT-LOG.md' }) });
      await resolve(breach, 'FIX', { operatorApproved: true });
      expect((await worker(breach)).blockers.join(' ')).toMatch(/holds a breach/);
    });

    it('never dispatches when declared counts disagree, even with operator approval', async () => {
      const e = setup();
      await finishGoldfish(e, '### G1-1 🟢 Nit — x\n');
      await expect(resolve(e, 'FIX', { operatorApproved: true })).resolves.toBeTruthy();
      expect((await worker(e)).blockers.join(' ')).toMatch(/declared counts/);
    });

    it('clears a missing mutant snippet only with operator approval', async () => {
      const e = setup();
      e.r.write(`docs/audits/${ID}-mutants.json`, JSON.stringify({ mutants: [{ id: 'M1', originalSnippet: 'const a = 1;' }] }));
      await finishGoldfish(e);
      await resolve(e, 'FIX');
      expect((await worker(e)).blockers.join(' ')).toMatch(/does not quote mutants M1/);
      await resolve(e, 'FIX', { operatorApproved: true });
      await expect(worker(e)).resolves.toMatchObject({ dispatched: true });
    });

    it('refuses a dirty src/ on a fresh dispatch, but allows resuming an IN_PROGRESS or BLOCKED W2_IMPL_IN_PROGRESS phase', async () => {
      const e = setup();
      await finishGoldfish(e);
      await resolve(e, 'FIX');
      e.r.write('src/a.ts', 'export const a = 2;\n');
      const res = await worker(e);
      expect(res.blockers.join(' ')).toMatch(/src\/ is not clean/);

      for (const status of ['BLOCKED', 'IN_PROGRESS'] as const) {
        const resume = setup();
        await finishGoldfish(resume);
        await resolve(resume, 'FIX');
        resume.r.write(`docs/ladder/phases/${ID}.md`, `## Phase \`${ID}\`: A\n\n* **Status:** ${status}\n`);
        resume.r.write('src/a.ts', 'export const a = 2;\n');
        const resumed = await worker(resume);
        expect(resumed).toMatchObject({ dispatched: true, checkpoint: 'W2_IMPL_IN_PROGRESS' });
        expect(resumed.prompt).toMatch(/Resume from W2_IMPL_IN_PROGRESS/);
      }
    });
  });

  it('complete_worker reports each gate', async () => {
    const e = setup({ mutationGate: '{"required":true,"failures":["no report"]}' });
    const failed = await e.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(failed.passed).toBe(false);
    expect(Object.fromEntries(failed.gates.map((g: { name: string; ok: boolean }) => [g.name, g.ok]))).toEqual({ 'mutation-report': false, 'debt-ledger': true, 'src-clean': true, 'worker-log': false, 'graph-finalized': false });
    const ok = setup();
    ok.r.write('docs/logs/WORKER-LOG.md', `${ID}\n`);
    ok.r.write('graphify-out/.graphify_update_status.json', '{"state":"finalized"}');
    await expect(ok.tools.ladderAction({ action: 'complete_worker', phaseId: ID })).resolves.toMatchObject({ passed: true });
  });

  it('complete_worker fails the debt-ledger gate on open rows or parse failures', async () => {
    const openOnly = setup({ debtGate: '{"open":[{"id":"DEBT-99"}],"failures":[]}' });
    const openRes = await openOnly.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(openRes.passed).toBe(false);
    const openGate = openRes.gates.find((g: { name: string }) => g.name === 'debt-ledger');
    expect(openGate).toMatchObject({ ok: false });
    expect(openGate.detail).toContain('DEBT-99');

    const failuresOnly = setup({ debtGate: '{"open":[],"failures":["malformed §3"]}' });
    const failRes = await failuresOnly.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(failRes.passed).toBe(false);
    const failGate = failRes.gates.find((g: { name: string }) => g.name === 'debt-ledger');
    expect(failGate).toMatchObject({ ok: false });
    expect(failGate.detail).toContain('malformed §3');
  });

  describe('complete_worker cleanup', () => {
    const LADDER = (status: string): string => `## Phase \`${ID}\`: Title\n\n* **Status:** ${status}\n\n---\n\n## Phase \`PX-10\`: Other\n\n* **Status:** DONE\n\n---\n`;
    const passing = (ladder: string): Env => {
      const e = setup();
      e.r.write('docs/logs/WORKER-LOG.md', `${ID}\n`);
      e.r.write('graphify-out/.graphify_update_status.json', '{"state":"finalized"}');
      e.r.write(`docs/ladder/phases/${ID}.md`, ladder.split('---\n')[0]!);
      e.r.write('docs/ladder/phases/PX-10.md', ladder.split('---\n')[1]!);
      for (const f of [`phase-${ID}-slice.md`, `phase-${ID}-goldfish.md`, 'px-1-external-review.md', 'phase-PX-10-slice.md', 'agy-usage-ledger.json']) e.r.write(`.agent/tmp/${f}`, 'x');
      return e;
    };

    it('deletes the finished phase files and stale files of other phases, and nothing else', async () => {
      const e = passing(LADDER('DONE'));
      const res = await e.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(res.cleaned).toEqual(expect.arrayContaining([`phase-${ID}-slice.md`, `phase-${ID}-goldfish.md`, 'px-1-external-review.md', 'phase-PX-10-slice.md']));
      expect(res.cleaned).toHaveLength(4);
      expect(existsSync(e.tmp(`phase-${ID}-slice.md`))).toBe(false);
      expect(existsSync(e.tmp('phase-PX-10-slice.md'))).toBe(false);
      expect(existsSync(e.tmp('agy-usage-ledger.json'))).toBe(true);
    });

    it('keeps a phase whose Goldfish holds the lock', async () => {
      const e = passing(LADDER('DONE'));
      e.r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-10' }));
      const res = await e.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(res.cleaned).not.toContain('phase-PX-10-slice.md');
      expect(existsSync(e.tmp('phase-PX-10-slice.md'))).toBe(true);
    });

    it('keeps the files while the phase is not DONE or a gate fails', async () => {
      const open = passing(LADDER('IN_PROGRESS'));
      await expect(open.tools.ladderAction({ action: 'complete_worker', phaseId: ID })).resolves.toMatchObject({ passed: true, cleaned: [] });
      expect(existsSync(open.tmp(`phase-${ID}-slice.md`))).toBe(true);
      const failed = passing(LADDER('DONE'));
      failed.r.write('graphify-out/.graphify_update_status.json', '{"state":"running"}');
      await expect(failed.tools.ladderAction({ action: 'complete_worker', phaseId: ID })).resolves.toMatchObject({ passed: false, cleaned: [] });
      expect(existsSync(failed.tmp(`phase-${ID}-slice.md`))).toBe(true);
    });

    it('invokes build:single best-effort when package.json defines scripts["build:single"] without failing passed on bundler errors', async () => {
      const e = passing(LADDER('DONE'));
      const noScriptRes = await e.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect('shareBundle' in noScriptRes).toBe(false);

      const withBundle = passing(LADDER('DONE'));
      withBundle.r.write('package.json', JSON.stringify({ name: 'tmp', scripts: { 'build:single': 'node scripts/build-singlefile.mjs' } }));
      withBundle.r.write(
        'scripts/build-singlefile.mjs',
        'const idx = process.argv.indexOf("--phase"); const p = idx >= 0 ? process.argv[idx + 1] : null; console.log(JSON.stringify({ ok: true, phase: p, shortSha: "abc1234", latestPath: "artifacts/share/electron-canvas-latest.html", phasePath: `artifacts/share/electron-canvas-${p}-abc1234.html`, bytes: 4321 }));\n',
      );
      const okRes = await withBundle.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(okRes).toMatchObject({
        passed: true,
        shareBundle: {
          ok: true,
          latestPath: 'artifacts/share/electron-canvas-latest.html',
          phasePath: `artifacts/share/electron-canvas-${ID}-abc1234.html`,
          bytes: 4321,
          shortSha: 'abc1234',
        },
      });

      const brokenBundle = passing(LADDER('DONE'));
      brokenBundle.r.write('package.json', JSON.stringify({ name: 'tmp', scripts: { 'build:single': 'node scripts/build-singlefile.mjs' } }));
      brokenBundle.r.write('scripts/build-singlefile.mjs', 'console.error("esbuild boom"); process.exit(1);\n');
      const errRes = await brokenBundle.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(errRes).toMatchObject({
        passed: true,
        shareBundle: {
          ok: false,
          error: expect.stringContaining('esbuild boom'),
        },
      });
    });
  });

  describe('dispatch_goldfish purge', () => {
    const block = (id: string, status: string): string => `## Phase \`${id}\`: Title\n\n* **Status:** ${status}\n\n---\n\n`;
    const seeded = (): Env => {
      const e = setup({ hub: false });
      e.r.write(`docs/ladder/phases/${ID}.md`, block(ID, 'READY'));
      e.r.write('docs/ladder/phases/PX-2.md', block('PX-2', 'IN_PROGRESS'));
      e.r.write('docs/ladder/phases/PX-3.md', block('PX-3', 'READY'));
      e.r.write('docs/ladder/phases/PX-4.md', block('PX-4', 'READY'));
      e.r.write('docs/ladder/phases/PX-5.md', block('PX-5', 'DONE'));
      for (const f of ['phase-PX-2-handoff.md', 'phase-PX-3-goldfish-gate.json', 'phase-PX-3-slice.md', 'phase-PX-4-slice.md', 'phase-PX-5-goldfish-gate.json', 'phase-PX-10-slice.md', 'phase-VER-5F-FIX-5F-goldfish.md', 'px-5-external-review.md']) e.r.write(`.agent/tmp/${f}`, '{}');
      return e;
    };

    it('deletes other phases files and keeps a running Worker, an open gate and non-phase files', async () => {
      const e = seeded();
      const res = await dispatch(e, { mode: 'prompt_only' });
      expect([...res.purged].sort()).toEqual(['phase-PX-10-slice.md', 'phase-PX-4-slice.md', 'phase-PX-5-goldfish-gate.json', 'phase-VER-5F-FIX-5F-goldfish.md']);
      for (const f of ['phase-PX-2-handoff.md', 'phase-PX-3-goldfish-gate.json', 'phase-PX-3-slice.md', 'px-5-external-review.md', `phase-${ID}-slice.md`]) expect(existsSync(e.tmp(f)), f).toBe(true);
      for (const f of res.purged) expect(existsSync(e.tmp(f)), f).toBe(false);
    });

    it('deletes nothing when the dispatch is refused', async () => {
      const e = seeded();
      await expect(dispatch(e, { model: 'claude-opus-5-6' })).rejects.toThrow();
      expect(existsSync(e.tmp('phase-PX-4-slice.md'))).toBe(true);
    });
  });

  describe('quota-gated dispatch', () => {
    const registry = (e: Env) => JSON.parse(readFileSync(e.tmp('model-registry.json'), 'utf8'));
    const setQuota = (e: Env, pct: number, window = 'weekly') => e.tools.ladderAction({ action: 'update_model_capabilities', quotaPools: { claude_pro: { [window]: { remainingPct: pct } } } });
    const claude = (e: Env, extra: object = {}) => dispatch(e, { preferredHost: 'claude', ...extra });
    const lock = (e: Env) => JSON.parse(readFileSync(e.tmp('goldfish-lock.json'), 'utf8'));

    it('stops before the lock, the host and the deduction, then resumes on the decision', async () => {
      const e = setup();
      await setQuota(e, 15);
      await expect(claude(e)).resolves.toMatchObject({ dispatched: false, status: 'QUOTA_APPROVAL_REQUIRED', limitingWindows: ['weekly'] });
      expect(existsSync(e.tmp('goldfish-lock.json'))).toBe(false);
      expect(e.spawned).toEqual([]);
      expect(registry(e).quotaPools.claude_pro.weekly.remainingPct).toBe(15);
      const res = await claude(e, { confirmQuotaDecision: 'switch_provider' });
      expect(res).toMatchObject({ dispatched: true, quotaDecision: 'switch_provider', mode: 'desktop' });
      expect(stubCalls(e)).toHaveLength(1);
      expect(registry(e).quotaPools.claude_pro.weekly.remainingPct).toBe(15);
    });

    it('resumes through update_model_capabilities', async () => {
      const e = setup();
      await setQuota(e, 15);
      const res = await e.tools.ladderAction({ action: 'update_model_capabilities', dispatchRole: { role: 'goldfish', phaseId: ID, preferredHost: 'claude', confirmQuotaDecision: 'force_primary' } });
      expect(res.dispatch).toMatchObject({ dispatched: true, mode: 'claude', quotaDecision: 'force_primary' });
    });

    it('starts a Claude Goldfish detached in tmux with --remote-control, session-locked, with no shell, MCP or memory, and a review-length timeout', async () => {
      const e = setup();
      const res = await claude(e);
      expect(res.mode).toBe('claude');
      expect(lock(e).sessionId).toBe(res.conversationId);
      expect(Date.parse(lock(e).expiresAt)).toBeGreaterThan(Date.now() + 60 * 60_000);
      const [command] = e.spawned;
      expect(command).toContain('tmux new-session -d');
      expect(command).toContain(`'ec-goldfish-${ID}'`);
      expect(command).toContain('CLAUDE_CODE_DISABLE_AUTO_MEMORY=1');
      expect(command).toContain('DISABLE_AUTOUPDATER=1');
      expect(command).toContain('history-limit 50000');
      expect(command).toContain('capture-pane -t');
      expect(command).toContain('-p -J -S -');
      expect(command).not.toContain('pipe-pane');
      expect(command).toContain(`'--remote-control' 'Goldfish ${ID}'`);
      expect(command).toContain("'--no-chrome'");
      expect(command).toContain("'--permission-mode' 'acceptEdits'");
      expect(command).toContain(`'--session-id' '${res.conversationId}'`);
      expect(command).toContain("'--tools' 'Read,Grep,Glob,Write,Edit,Agent'");
      expect(command).toContain("'--allowedTools' 'Read,Grep,Glob,Write,Edit,Agent'");
      expect(command).toContain("'--agents'");
      expect(command).toContain(`EC_GOLDFISH_LOCK_ID='${res.conversationId}'`);
      expect(lock(e).stages).toEqual(['G1', 'G2', 'G3', 'G4', 'G5']);
      expect(res).toMatchObject({ remoteUrl: null, stages: ['G1', 'G2', 'G3', 'G4', 'G5'] });
      expect(res.operatorLink).toBeUndefined();
      expect(command).toContain("'--strict-mcp-config'");
      expect(command).toContain(`'--foreground' '--kill-after=5s' '${CONFIG.goldfishTimeoutSeconds}s'`);
      expect(stubCalls(e)).toEqual([]);
      expect(registry(e).activeDispatches.goldfish).toMatchObject({ host: 'claude', family: 'claude', phaseId: ID });
    });

    it('passes the --agents JSON and the coordinator prompt through both shell layers unchanged', async () => {
      const e = setup();
      const res = await claude(e);
      const out = mkdtempSync(join(tmpdir(), 'ec-goldfish-argv-'));
      try {
        const fakeTmux = `tmux() { if [ "$1" = new-session ]; then printf '%s' "\${@: -1}" > '${out}/inner'; fi; return 0; }`;
        expect(spawnSync('bash', ['-c', `${fakeTmux}; ${e.spawned[0]}`], { encoding: 'utf8' }).status).toBe(0);
        const inner = readFileSync(join(out, 'inner'), 'utf8');
        const fakeTimeout = `timeout() { printf '%s\\0' "$@" > '${out}/argv'; }; tmux() { :; }`;
        spawnSync('bash', ['-c', `${fakeTimeout}; ${inner}`], { encoding: 'utf8', cwd: out });
        const argv = readFileSync(join(out, 'argv'), 'utf8').split('\0').slice(0, -1);
        const stages = ['G1', 'G2', 'G3', 'G4', 'G5'];
        expect(JSON.parse(argv[argv.indexOf('--agents') + 1])).toEqual(
          goldfishAgents({ id: ID, stages, root: e.r.root, model: String(res.model) }),
        );
        expect(argv.at(-1)).toBe(goldfishCoordinatorPrompt({ id: ID, stages }));
        expect(argv.at(-1)).toBe(res.prompt);
        expect(argv[argv.indexOf('--session-id') + 1]).toBe(res.conversationId);
      } finally {
        rmSync(out, { recursive: true, force: true });
      }
    });

    it('defines one read-and-write-own-file stage agent per stage on the inherited model, and a coordinator that never reads a stage file', () => {
      const agents = goldfishAgents({ id: ID, stages: ['G1', 'G2', 'G5'], root: '/r' });
      expect(Object.keys(agents)).toEqual(['goldfish-g1', 'goldfish-g2', 'goldfish-g5']);
      for (const [name, agent] of Object.entries(agents)) {
        expect(agent.tools, name).toEqual(['Read', 'Grep', 'Glob', 'Write']);
        expect(agent.model, name).toBe('inherit');
        expect(agent.prompt, name).toContain(`.agent/tmp/phase-${ID}-goldfish-${name.slice(-2).toUpperCase()}.md`);
      }
      const prompt = goldfishCoordinatorPrompt({ id: ID, stages: ['G1', 'G2', 'G5'] });
      expect(prompt).toContain('subagent_type goldfish-g1, goldfish-g2, goldfish-g5');
      expect(prompt).toContain(`Do NOT call Read on .agent/tmp/phase-${ID}-goldfish-G1.md`);
      expect(prompt).toContain('docs/logs/GOLDFISH-LOG.md');
      expect(prompt).not.toMatch(/in order in this session/);
    });

    it('returns the Remote Control link from the pane, stores it in the lock and the registry, and asks the Elephant to print it', async () => {
      const url = 'https://claude.ai/code/session_01ABCdef';
      const panes: string[] = [];
      const e = setup({ readGoldfishPane: (session) => (panes.push(session), panes.length < 2 ? 'starting…' : `\x1b[2m/remote-control is active · at \x1b[4m${url}\x1b[0m\n`) });
      const res = await claude(e);
      expect(panes[0]).toBe(`ec-goldfish-${ID}`);
      expect(res).toMatchObject({ remoteUrl: url, operatorLink: `[Goldfish ${ID} — Claude Web Live Session](${url})`, elephantActionRequired: expect.stringContaining(url) });
      expect(lock(e)).toMatchObject({ remoteUrl: url, sessionId: res.conversationId });
      expect(registry(e).activeDispatches.goldfish).toMatchObject({ remoteUrl: url });
    });

    it('dispatches with remoteUrl null when the link never appears, and without --remote-control or polling when remoteControl is false', async () => {
      const saved = CONFIG.remoteUrlTimeoutMs;
      CONFIG.remoteUrlTimeoutMs = 50;
      try {
        let polls = 0;
        const e = setup({ readGoldfishPane: () => (polls++, null) });
        const res = await claude(e);
        expect(res).toMatchObject({ dispatched: true, remoteUrl: null });
        expect(polls).toBeGreaterThan(0);
        expect(lock(e).remoteUrl).toBeUndefined();
        polls = 0;
        const off = setup({ readGoldfishPane: () => (polls++, null) });
        await claude(off, { remoteControl: false });
        expect(off.spawned[0]).not.toContain('--remote-control');
        expect(polls).toBe(0);
      } finally {
        CONFIG.remoteUrlTimeoutMs = saved;
      }
    });

    it('records coordinator, per-stage and total token usage from the Claude transcripts in the gate and the ledger', async () => {
      const e = setup();
      const res = await claude(e);
      const dir = join(e.home, '.claude/projects', e.r.root.replace(/[^A-Za-z0-9]/g, '-'));
      const msg = (id: string, input: number, output: number) => JSON.stringify({ type: 'assistant', message: { id, usage: { input_tokens: input, cache_creation_input_tokens: 10, cache_read_input_tokens: 100, output_tokens: output } } });
      mkdirSync(join(dir, res.conversationId, 'subagents'), { recursive: true });
      writeFileSync(join(dir, `${res.conversationId}.jsonl`), [msg('m1', 1, 5), msg('m1', 1, 5), msg('m2', 2, 7), '{"type":"user"}', 'not json'].join('\n'));
      writeFileSync(join(dir, res.conversationId, 'subagents', 'agent-a1.jsonl'), msg('s1', 3, 11));
      writeFileSync(join(dir, res.conversationId, 'subagents', 'agent-a1.meta.json'), JSON.stringify({ agentType: 'goldfish-g1' }));
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${JSON.stringify({ decision: 'allow', tool: 'Read', args: '{}' })}\n`);
      for (const stage of ['G1', 'G2', 'G3', 'G4', 'G5']) e.r.write(`.agent/tmp/phase-${ID}-goldfish-${stage}.md`, `# ${stage}\n0 🔴 Blocker | 0 🟡 Major | 0 🟢 Nit\n`);
      e.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      const done = await e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
      expect(done).toMatchObject({ status: 'complete', usage: { coordinator: { input: 3, output: 12, messages: 2 }, perStage: { G1: { input: 3, output: 11, cacheRead: 100 } }, total: { input: 6, cacheCreate: 30, cacheRead: 300, output: 23, messages: 3 } } });
      const [key] = Object.keys(registry(e).dispatches);
      expect(registry(e).dispatches[key].usage).toMatchObject({ output: 23 });
    });

    it('treats a per-minute 429 burst as an ordinary failure that leaves both plan windows unmarked', async () => {
      const e = setup();
      await claude(e, { approvedModel: 'claude-opus-5-6' });
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-claude.exit`, '1\n');
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-claude.log`, 'API Error: 429 Too Many Requests (rate limit exceeded)\n');
      const res = await e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
      expect(res).toMatchObject({ status: 'not_ready', lockActive: false, burstLimited: true, detail: expect.stringMatching(/per-minute rate limit/) });
      expect(registry(e).quotaPools.claude_pro.window5h.state).toBe('normal');
      expect(registry(e).quotaPools.claude_pro.weekly.state).toBe('normal');
    });

    it('waits for G1..G5 and GOLDFISH-LOG.md while a live Claude PTY session has not exited', async () => {
      const e = setup();
      await claude(e);
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${JSON.stringify({ decision: 'allow', tool: 'Read', args: '{}' })}\n`);
      for (const stage of ['G1', 'G2']) {
        e.r.write(`.agent/tmp/phase-${ID}-goldfish-${stage}.md`, `# ${stage}\n0 🔴 Blocker | 0 🟡 Major | 0 🟢 Nit\n`);
      }
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ status: 'not_ready', lockActive: true, detail: expect.stringMatching(/G1, G2, G3, G4, G5/) });
      for (const stage of ['G3', 'G4', 'G5']) {
        e.r.write(`.agent/tmp/phase-${ID}-goldfish-${stage}.md`, `# ${stage}\n0 🔴 Blocker | 0 🟡 Major | 0 🟢 Nit\n`);
      }
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ status: 'not_ready', lockActive: true, detail: expect.stringMatching(/GOLDFISH-LOG\.md/) });
      e.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ status: 'complete', lockActive: false, passed: true, stages: ['G1', 'G2', 'G3', 'G4', 'G5'] });
    });

    it('waits for goldfish-done.json while the interactive Claude tmux session is alive, then completes and cleans done.json', async () => {
      let alive = true;
      const e = setup({ isGoldfishSessionAlive: () => alive });
      const res = await claude(e, { approvedModel: 'claude-fable-5-2' });
      expect(e.spawned[0]).toContain("'--model' 'claude-fable-5-2[1m]'");
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${JSON.stringify({ decision: 'allow', tool: 'Read', args: '{}' })}\n`);
      for (const stage of ['G1', 'G2', 'G3', 'G4', 'G5']) {
        e.r.write(`.agent/tmp/phase-${ID}-goldfish-${stage}.md`, `# ${stage}\n0 🔴 Blocker | 0 🟡 Major | 0 🟢 Nit\n`);
      }
      e.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({
        status: 'not_ready',
        lockActive: true,
        detail: expect.stringMatching(/goldfish-done\.json/),
      });
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-done.json`, JSON.stringify({ phaseId: ID, sessionId: res.conversationId, stoppedAt: new Date().toISOString() }));
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({
        status: 'complete',
        lockActive: false,
        passed: true,
        stages: ['G1', 'G2', 'G3', 'G4', 'G5'],
      });
      expect(existsSync(e.tmp(`phase-${ID}-goldfish-done.json`))).toBe(false);
      alive = false;
    });

    it('never sends a Claude model to the Hub: approvedModel takes the Claude path', async () => {
      const e = setup();
      await dispatch(e, { approvedModel: 'claude-sonnet-5-6' });
      expect(e.spawned).toHaveLength(1);
      expect(stubCalls(e)).toEqual([]);
    });

    it('deducts for a launch, charges a later re-review, and charges nothing for a prompt or a Hub failure', async () => {
      const e = setup();
      await claude(e, { approvedModel: 'claude-sonnet-5-6' });
      expect(registry(e).quotaPools.claude_pro.window5h.remainingPct).toBe(91.5);
      await e.tools.ladderAction({ action: 'restore_locks' });
      await claude(e, { approvedModel: 'claude-sonnet-5-6' });
      expect(registry(e).quotaPools.claude_pro.window5h.remainingPct).toBe(83);
      await e.tools.ladderAction({ action: 'restore_locks' });
      await claude(e, { approvedModel: 'claude-sonnet-5-6', mode: 'prompt_only' });
      expect(registry(e).quotaPools.claude_pro.window5h.remainingPct).toBe(83);
      expect(e.spawned).toHaveLength(2);
      const offline = setup({ hub: false });
      await expect(dispatch(offline)).resolves.toMatchObject({ mode: 'prompt_only' });
      expect(Object.keys(registry(offline).dispatches)).toEqual([]);
    });

    it('marks the window, clears the lock and asks the operator when a Claude Goldfish hits a limit', async () => {
      const e = setup();
      await claude(e, { approvedModel: 'claude-opus-5-6' });
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-claude.exit`, '1\n');
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-claude.log`, 'Claude usage limit reached.\n');
      const res = await e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
      expect(res).toMatchObject({ status: 'QUOTA_APPROVAL_REQUIRED', dispatched: false, lockActive: false, limitingWindows: ['window5h'], primaryMatch: { id: 'claude-opus-5-6' } });
      expect(registry(e).quotaPools.claude_pro.window5h.state).toBe('exhausted');
      expect(existsSync(e.tmp('goldfish-lock.json'))).toBe(false);
    });

    it('reports a non-quota failure and a run still going without touching quota, and refunds burn + clears lock on spawn crash (exit 127)', async () => {
      const e = setup();
      mkdirSync(join(e.home, '.local', 'bin'), { recursive: true });
      writeFileSync(join(e.home, '.local', 'bin', 'claude'), '#!/bin/sh\n');
      await claude(e, { approvedModel: 'claude-opus-5-6' });
      expect(e.spawned[0]).toContain(`'${join(e.home, '.local', 'bin', 'claude')}'`);
      expect(e.spawned[0]).toContain(`PATH='${join(e.home, '.local', 'bin')}:`);
      expect(registry(e).quotaPools.claude_pro.window5h.remainingPct).toBe(85);
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ status: 'not_ready', lockActive: true, detail: expect.stringMatching(/No report/) });
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-claude.exit`, '127\n');
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ status: 'not_ready', lockActive: false, detail: expect.stringMatching(/exited 127/) });
      expect(existsSync(e.tmp('goldfish-lock.json'))).toBe(false);
      expect(registry(e).quotaPools.claude_pro.window5h.state).toBe('normal');
      expect(registry(e).quotaPools.claude_pro.window5h.remainingPct).toBe(100);
      expect(registry(e).quotaPools.claude_pro.weekly.remainingPct).toBe(100);
      expect(Object.keys(registry(e).dispatches)).toEqual([]);
    });

    it('takes the Antigravity 5h window from the Hub', async () => {
      const server = createServer((_req, res) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ userStatus: { cascadeModelConfigData: { clientModelConfigs: [{ label: 'Gemini 3.8 Flash (High)', quotaInfo: { remainingFraction: 0.1, resetTime: new Date(Date.now() + 3_600_000).toISOString() } }] } } }));
      });
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      try {
        const e = setup({ port: (server.address() as AddressInfo).port });
        await expect(dispatch(e)).resolves.toMatchObject({ status: 'QUOTA_APPROVAL_REQUIRED', limitingWindows: ['window5h'] });
      } finally {
        server.close();
      }
    });

    const withHub = async (configs: object[], run: (port: number) => Promise<void>) => {
      const server = createServer((_req, res) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ userStatus: { cascadeModelConfigData: { clientModelConfigs: configs } } }));
      });
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      try {
        await run((server.address() as AddressInfo).port);
      } finally {
        server.close();
      }
    };
    const flashHigh = (remainingFraction: number) => ({ label: 'Gemini 3.8 Flash (High)', quotaInfo: { remainingFraction, resetTime: new Date(Date.now() + 3_600_000).toISOString() } });
    const markAgy = (e: Env, update: object) => e.tools.ladderAction({ action: 'update_model_capabilities', quotaPools: { antigravity_ultra: { window5h: update } } });

    it('keeps an operator low or exhausted mark through a healthy Hub reading, until that window resets', async () => {
      await withHub([flashHigh(0.9)], async (port) => {
        const e = setup({ port });
        await markAgy(e, { state: 'exhausted' });
        await expect(dispatch(e)).resolves.toMatchObject({ status: 'QUOTA_APPROVAL_REQUIRED', limitingWindows: ['window5h'] });
        expect(registry(e).quotaPools.antigravity_ultra.window5h.state).toBe('exhausted');
        const expired = setup({ port });
        await markAgy(expired, { state: 'exhausted', resetsAt: new Date(Date.now() - 60_000).toISOString() });
        await expect(dispatch(expired)).resolves.toMatchObject({ dispatched: true, mode: 'desktop' });
        expect(registry(expired).quotaPools.antigravity_ultra.window5h.state).toBe('normal');
      });
    });

    it('reads only allowlisted models from the Hub', async () => {
      await withHub([{ label: 'Gemini 9 Other (High)', quotaInfo: { remainingFraction: 0.01 } }, flashHigh(0.9)], async (port) => {
        const e = setup({ port });
        await expect(dispatch(e)).resolves.toMatchObject({ dispatched: true });
        expect(registry(e).quotaPools.antigravity_ultra.window5h.remainingPct).toBe(90 - CONFIG.modelCapabilities['gemini-helium-xhigh'].estBurn.goldfish.window5hPct);
      });
    });

    it('rechecks an audited call with all its arguments, so an allowed Glob is not counted as a breach', async () => {
      const e = setup();
      await dispatch(e);
      const audited = (tool: string, args: object) => JSON.stringify({ decision: 'allow', tool, args: JSON.stringify(args) });
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${audited('Glob', { pattern: 'src/**/*.ts', path: e.r.root })}\n`);
      e.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, REPORT);
      e.r.write('docs/logs/GOLDFISH-LOG.md', `# Log\n${ID} friction\n`);
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ breaches: [], auditClean: true });
      const leaked = setup();
      await dispatch(leaked);
      leaked.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${audited('Glob', { pattern: 'docs/**', path: leaked.r.root })}\n`);
      leaked.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, REPORT);
      leaked.r.write('docs/logs/GOLDFISH-LOG.md', `# Log\n${ID} friction\n`);
      const res = await leaked.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
      expect(res.breaches).toHaveLength(1);
    });

    it('validates updates: a pool, window, state or override it does not know is refused', async () => {
      const e = setup();
      const update = (input: object) => e.tools.ladderAction({ action: 'update_model_capabilities', ...input });
      await expect(update({ quotaPools: { nope: {} } })).rejects.toThrow(/Unknown quota pool/);
      await expect(update({ quotaPools: { claude_pro: { daily: {} } } })).rejects.toThrow(/Unknown quota window/);
      await expect(update({ quotaPools: { claude_pro: { weekly: { state: 'fine' } } } })).rejects.toThrow(/Unknown quota state/);
      await expect(update({ quotaPools: { claude_pro: { weekly: { remainingPct: 120 } } } })).rejects.toThrow(/0 to 100/);
      await expect(update({ capabilityOverrides: { nope: {} } })).rejects.toThrow(/Unknown model/);
      await update({ capabilityOverrides: { 'gemini-3.8-flash-medium': { host: 'claude', capabilities: { speed: 0.5 } } } });
      const { models } = await e.tools.ladderQuery({ query: 'model_capabilities' });
      expect(models['gemini-3.8-flash-medium']).toMatchObject({ host: 'antigravity', capabilities: { speed: 0.5 } });
    });

    it('survives every purge', async () => {
      const e = setup();
      await setQuota(e, 50);
      e.r.write(`docs/ladder/phases/${ID}.md`, `## Phase \`${ID}\`: T\n\n* **Status:** DONE\n`);
      e.r.write('docs/logs/WORKER-LOG.md', `${ID}\n`);
      e.r.write('graphify-out/.graphify_update_status.json', '{"state":"finalized"}');
      await expect(e.tools.ladderAction({ action: 'complete_worker', phaseId: ID })).resolves.toMatchObject({ passed: true });
      expect(registry(e).quotaPools.claude_pro.weekly.remainingPct).toBe(50);
    });
  });

  describe('role hosts', () => {
    const resolveFix = (e: Env, extra: object = {}) => e.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision: 'FIX', note: 'done' }], ...extra });
    const review = async (e: Env, host?: string) => {
      if (host) await e.tools.ladderAction({ action: 'switch_role', role: 'goldfish', host });
      await dispatch(e);
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${JSON.stringify({ decision: 'allow', tool: 'Read', args: '{}' })}\n`);
      e.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, REPORT);
      e.r.write('docs/logs/GOLDFISH-LOG.md', `# Log\n${ID} friction\n`);
      await e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
    };

    it('requires approval when Elephant and Goldfish share a family, and not otherwise', async () => {
      const same = setup();
      await review(same, 'claude');
      await expect(resolveFix(same)).resolves.toMatchObject({ requiresOperatorApproval: true, reason: 'homo-model-elephant-goldfish' });
      const blocked = await same.tools.ladderAction({ action: 'dispatch_worker', phaseId: ID });
      expect(blocked.blockers.join(' ')).toMatch(/share a model family/);
      await resolveFix(same, { operatorApproved: true });
      await expect(same.tools.ladderAction({ action: 'dispatch_worker', phaseId: ID })).resolves.toMatchObject({ dispatched: true });
      const mixed = setup();
      await review(mixed);
      await expect(resolveFix(mixed)).resolves.toMatchObject({ requiresOperatorApproval: false });
    });

    it('hands a Claude Worker to the operator as a command, and a Claude-host Worker never reaches the Hub', async () => {
      const e = setup();
      await review(e);
      await resolveFix(e);
      await e.tools.ladderAction({ action: 'switch_role', role: 'worker', host: 'claude' });
      const before = stubCalls(e).length;
      const res = await e.tools.ladderAction({ action: 'dispatch_worker', phaseId: ID });
      expect(res).toMatchObject({ dispatched: true, mode: 'prompt_only', host: 'claude' });
      expect(res.command).toMatch(/^claude --remote-control 'Worker PX-1' --model claude-/);
      expect(stubCalls(e)).toHaveLength(before);
      expect(e.spawned).toEqual([]);
    });

    it('starts one Antigravity finalizer after a Claude Worker, and keeps the files until it finishes', async () => {
      const e = setup();
      e.r.write(`docs/ladder/phases/${ID}.md`, `## Phase \`${ID}\`: T\n\n* **Status:** DONE\n`);
      e.r.write('docs/logs/WORKER-LOG.md', `${ID}\n`);
      e.r.write('graphify-out/.graphify_update_status.json', '{"state":"running"}');
      e.r.write(`.agent/tmp/phase-${ID}-slice.md`, 'x');
      e.r.write('.agent/tmp/model-registry.json', JSON.stringify({ activeDispatches: { worker: { host: 'claude', phaseId: ID } } }));
      const first = await e.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(first).toMatchObject({ passed: false, cleaned: [], pendingGraphFinalizer: { model: 'gemini-helium-low' } });
      await e.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(stubCalls(e).filter((c) => c.includes('graph:semantic'))).toHaveLength(1);
      expect(existsSync(e.tmp(`phase-${ID}-slice.md`))).toBe(true);
    });

    it('runs no finalizer for an Antigravity Worker', async () => {
      const e = setup();
      e.r.write('docs/logs/WORKER-LOG.md', `${ID}\n`);
      const res = await e.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(res.pendingGraphFinalizer).toBeUndefined();
      expect(stubCalls(e)).toEqual([]);
    });

    it('routes worker:dsh to deepseek-flash, rejects elephant/goldfish on dsh, launches detached ec-worker tmux (or prompt_only), and enforces post-hoc baseHead ladder firewall + finalizer fallback', async () => {
      expect(HOSTS).toEqual(['antigravity', 'claude', 'dsh']);
      expect(defaultRegistry().quotaPools.deepseek_api).toMatchObject({
        window5h: { remainingPct: 100, state: 'normal', lowThresholdPct: 10 },
        weekly: { remainingPct: 100, state: 'normal', lowThresholdPct: 10 },
      });

      const workerDemand = demandFromText({ phaseId: 'PHYS-1B2', role: 'worker', text: PHYSICS_SPEC, hasMutants: true });
      const dshMatch = rankModels({ role: 'worker', demand: workerDemand, preferredHost: 'dsh' });
      expect(dshMatch.primaryMatch).toMatchObject({ id: 'deepseek-flash', host: 'dsh', quotaPool: 'deepseek_api', roleSuitability: 0.92 });
      expect(rankModels({ role: 'goldfish', demand: workerDemand, preferredHost: 'dsh' }).primaryMatch.fitScore).toBe(-1);
      expect(rankModels({ role: 'elephant', demand: workerDemand, preferredHost: 'dsh' }).primaryMatch.fitScore).toBe(-1);

      const e = setup({ env: { PATH: '/usr/bin:/bin' } });
      const initialIndex = [
        '## Master Execution Matrix',
        '',
        '| Order | Phase | Status | Title | Up | Down | Model | Mode | Effort |',
        '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
        `| **1** | **\`${ID}\`** | \`READY\` | Title | — | — | DeepSeek 4.1 Flash | \`Normal\` | \`Max\` |`,
        '',
      ].join('\n');
      const initialPhase = [
        `## Phase \`${ID}\`: Title`,
        '',
        `* **Phase ID:** \`${ID}\``,
        '* **Status:** READY',
        '* **Depends On (Upstream):** —',
        '* **Depended On By (Downstream):** —',
        '* **Functional Description:**',
        '  * Keep strict gate <= 0.32.',
        '* **Architectural / Design Description:**',
        '  * Exact hook points.',
        '* **Prompt Metadata:**',
        '  * **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` | **Budget:** `< 110 tasks`',
        '* **Prompt for the Implementation Agent:**',
        '  ```markdown',
        '  1. Implement Stage A.',
        '  ```',
        '* **Missing Information / TODOs:**',
        '  * **[Handoff Note]:** Code-fit pass 2026-11-16: verified.',
        '',
      ].join('\n');
      e.r.write('docs/ladder/INDEX.md', initialIndex);
      e.r.write(`docs/ladder/phases/${ID}.md`, initialPhase);
      e.r.commit('seed ladder');

      await expect(e.tools.ladderAction({ action: 'switch_role', role: 'elephant', host: 'dsh' })).rejects.toThrow(/dsh is a Worker-only host/);
      await expect(e.tools.ladderAction({ action: 'switch_role', role: 'goldfish', host: 'dsh' })).rejects.toThrow(/dsh is a Worker-only host/);
      await expect(e.tools.ladderAction({ action: 'dispatch_goldfish', phaseId: ID, preferredHost: 'dsh' })).rejects.toThrow(/dsh is a Worker-only host/);
      await expect(e.tools.ladderAction({ action: 'dispatch_elephant', phaseId: ID, preferredHost: 'dsh' })).rejects.toThrow(/dsh is a Worker-only host/);
      await expect(e.tools.ladderAction({ action: 'switch_role', role: 'worker', host: 'dsh' })).resolves.toMatchObject({
        roleHostPreferences: { worker: 'dsh' },
      });

      const matchViaTool = await e.tools.ladderQuery({ query: 'match_model', role: 'worker', phaseId: ID, preferredHost: 'dsh' });
      expect(matchViaTool.primaryMatch.id).toBe('deepseek-flash');

      await review(e);
      await resolveFix(e);
      e.r.commit('post-review');
      const expectedBaseHead = spawnSync('git', ['--no-optional-locks', 'rev-parse', 'HEAD'], { cwd: e.r.root, encoding: 'utf8' }).stdout.trim();

      // 1. prompt_only skips spawnDetached and deducts zero burn.
      const promptOnlyRes = await e.tools.ladderAction({ action: 'dispatch_worker', phaseId: ID, mode: 'prompt_only' });
      expect(promptOnlyRes).toMatchObject({
        dispatched: true,
        mode: 'prompt_only',
        host: 'dsh',
        model: 'deepseek-flash',
        profile: 'ec-worker',
        tmuxSession: `ec-worker-${ID}`,
        handoffPath: `.agent/tmp/phase-${ID}-handoff.md`,
        promptPath: `.agent/tmp/phase-${ID}-worker-prompt.txt`,
        logPath: `/tmp/ec-worker-${ID}.log`,
        baseHead: expectedBaseHead,
      });
      expect(e.spawned).toEqual([]);
      const regAfterPrompt = JSON.parse(readFileSync(e.tmp('model-registry.json'), 'utf8'));
      expect(regAfterPrompt.quotaPools.deepseek_api.window5h.remainingPct).toBe(100);

      // 2. desktop launches detached ec-worker-<ID> tmux with PATH export + stdin `- < promptPath` and records baseHead.
      const desktopRes = await e.tools.ladderAction({ action: 'dispatch_worker', phaseId: ID, mode: 'desktop' });
      expect(desktopRes).toMatchObject({
        dispatched: true,
        mode: 'desktop',
        host: 'dsh',
        model: 'deepseek-flash',
        profile: 'ec-worker',
        tmuxSession: `ec-worker-${ID}`,
        baseHead: expectedBaseHead,
      });
      expect(e.spawned).toHaveLength(1);
      expect(e.spawned[0]).toContain(`'ec-worker-${ID}'`);
      expect(e.spawned[0]).toContain('export NODE_OPTIONS=\\"--max-old-space-size=8192\\";');
      expect(e.spawned[0]).toContain(`export PATH='${dirname(process.execPath)}:${join(e.home, '.local', 'bin')}:/usr/bin:/bin'`);
      expect(e.spawned[0]).toContain(`dsh --profile ec-worker --permission-mode danger-full-access - < .agent/tmp/phase-${ID}-worker-prompt.txt 2>&1 | tee /tmp/ec-worker-${ID}.log`);
      expect(e.spawned[0]).not.toContain(' -p ');
      const promptOnDisk = readFileSync(e.tmp(`phase-${ID}-worker-prompt.txt`), 'utf8');
      expect(promptOnDisk).toContain(`.agent/tmp/phase-${ID}-handoff.md`);
      expect(promptOnDisk).toContain('docs/ladder/');
      expect(promptOnDisk).toContain('status --no-clip');
      expect(promptOnDisk).toContain('timeout: 1200000');
      expect(promptOnDisk).toContain('web_search');
      expect(promptOnDisk).toContain('120 s');

      const regAfterLaunch = JSON.parse(readFileSync(e.tmp('model-registry.json'), 'utf8'));
      expect(regAfterLaunch.activeDispatches.worker).toMatchObject({
        host: 'dsh',
        model: 'deepseek-flash',
        profile: 'ec-worker',
        baseHead: expectedBaseHead,
        promptPath: `.agent/tmp/phase-${ID}-worker-prompt.txt`,
        logPath: `/tmp/ec-worker-${ID}.log`,
      });
      expect(regAfterLaunch.quotaPools.deepseek_api.window5h.remainingPct).toBe(99);

      // 3. Legitimate CLI transitions (Status + Matrix row status + appended [Handoff Note]) pass verifyLadderFirewall and complete_worker.
      const doneIndex = initialIndex.replace('| `READY` |', '| `DONE` |');
      const donePhase = initialPhase
        .replace('* **Status:** READY', '* **Status:** DONE')
        .replace('Code-fit pass 2026-11-16: verified.', 'Code-fit pass 2026-11-16: verified.\n  * **[Handoff Note]:** Measured ratio 1.85 -> 1.95.');
      e.r.write('docs/ladder/INDEX.md', doneIndex);
      e.r.write(`docs/ladder/phases/${ID}.md`, donePhase);
      e.r.write('docs/logs/WORKER-LOG.md', `# Log\n${ID} done\n`);
      e.r.write('graphify-out/.graphify_update_status.json', '{"state":"ast-only"}');
      e.r.commit(`feat(${ID}): finish phase`);

      expect(verifyLadderFirewall(e.r.root, expectedBaseHead, ID)).toEqual({ ladderFirewallClean: true, ladderFirewallViolations: [] });

      // Unfinalized graphify triggers pendingGraphFinalizer on Antigravity just like claude:
      const unfinalized = await e.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(unfinalized).toMatchObject({
        passed: false,
        ladderFirewallClean: true,
        ladderFirewallViolations: [],
        pendingGraphFinalizer: { model: 'gemini-helium-low' },
      });

      // Tampering with Functional Description or Prompt Metadata fails closed with ladderFirewallViolations:
      e.r.write('graphify-out/.graphify_update_status.json', '{"state":"finalized"}');
      e.r.write(`docs/ladder/phases/${ID}.md`, donePhase.replace('Keep strict gate <= 0.32.', 'Keep relaxed gate <= 0.80.'));
      const tampered = await e.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(tampered.passed).toBe(false);
      expect(tampered.ladderFirewallClean).toBe(false);
      expect(tampered.ladderFirewallViolations.join('\n')).toContain('Keep relaxed gate <= 0.80.');

      // Restoring clean CLI-only ladder + finalized graphify passes complete_worker immediately and preserves model-registry.json:
      e.r.write(`docs/ladder/phases/${ID}.md`, donePhase);
      const cleanDone = await e.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(cleanDone).toMatchObject({ passed: true, ladderFirewallClean: true, ladderFirewallViolations: [] });
      expect(existsSync(e.tmp('model-registry.json'))).toBe(true);
    });

    it('detects dsh web argv / /proc fixtures and auto-downgrades desktop dsh dispatches to prompt_only without spawning', async () => {
      // Positive isDshWebArgv shapes
      expect(isDshWebArgv(['dsh', 'web'])).toBe(true);
      expect(isDshWebArgv(['/usr/local/bin/dsh', '--profile', 'web'])).toBe(true);
      expect(isDshWebArgv(['dsh', '--profile=web', '--permission-mode', 'default'])).toBe(true);
      expect(isDshWebArgv(['node', '/usr/local/bin/dsh', '--patch', 'x.yml', 'web'])).toBe(true);
      expect(isDshWebArgv(['node', '/opt/lib/node_modules/@deepseek-ai/dsh-cli/bin/dsh.js', 'web'])).toBe(true);
      expect(isDshWebArgv(['node', '/opt/dsh-state/.dsh/profiles/web/entry.js'])).toBe(true);
      expect(isDshWebArgv(['nodejs', '/opt/lib/@deepseek-ai/dsh-web-app/dist/server.js'])).toBe(true);

      // Negative isDshWebArgv shapes
      expect(isDshWebArgv([])).toBe(false);
      expect(isDshWebArgv(['dsh'])).toBe(false);
      expect(isDshWebArgv(['dsh', '--profile', 'ec-worker', '-'])).toBe(false);
      expect(isDshWebArgv(['dsh', '--profile=ec-worker'])).toBe(false);
      expect(isDshWebArgv(['dsh', 'plugin', 'web'])).toBe(false);
      expect(isDshWebArgv(['dsh', 'web', '--help'])).toBe(false);
      expect(isDshWebArgv(['dsh', '-V', 'web'])).toBe(false);
      expect(isDshWebArgv(['dsh', '--dump-config', 'web'])).toBe(false);
      expect(isDshWebArgv(['node', 'scripts/serve.js', 'web'])).toBe(false);

      // Temp /proc directory fixture for detectRunningDshWeb
      const procRoot = mkdtempSync(join(tmpdir(), 'ec-proc-fixture-'));
      try {
        expect(detectRunningDshWeb(join(procRoot, 'missing'), 100)).toEqual({ running: false, pid: null });
        mkdirSync(join(procRoot, 'self'), { recursive: true });
        mkdirSync(join(procRoot, '100'), { recursive: true });
        writeFileSync(join(procRoot, '100', 'cmdline'), 'dsh\0web\0');
        mkdirSync(join(procRoot, '2020'), { recursive: true });
        writeFileSync(join(procRoot, '2020', 'cmdline'), 'dsh\0--profile\0ec-worker\0-\0');
        mkdirSync(join(procRoot, '3030'), { recursive: true }); // no cmdline -> unreadable/exited
        expect(detectRunningDshWeb(procRoot, 100)).toEqual({ running: false, pid: null });

        mkdirSync(join(procRoot, '4242'), { recursive: true });
        writeFileSync(join(procRoot, '4242', 'cmdline'), 'node\0/usr/local/bin/dsh\0--profile\0web\0');
        expect(detectRunningDshWeb(procRoot, 100)).toEqual({ running: true, pid: 4242 });
      } finally {
        rmSync(procRoot, { recursive: true, force: true });
      }

      // dispatch_worker (host: 'dsh', mode: 'desktop') auto-downgrades when isDshWebRunning reports { running: true, pid: 4242 }
      const e = setup({ env: { PATH: '/usr/bin:/bin' }, isDshWebRunning: () => ({ running: true, pid: 4242 }) });
      e.r.write(
        `docs/ladder/phases/${ID}.md`,
        [
          `## Phase \`${ID}\`: Test Phase`,
          '',
          `* **Phase ID:** \`${ID}\``,
          '* **Status:** READY',
          '* **Missing Information / TODOs:**',
          '  * **[Handoff Note]:** Code-fit pass 2026-11-18: verified.',
          '',
        ].join('\n'),
      );
      e.r.commit('seed ladder');
      await e.tools.ladderAction({ action: 'switch_role', role: 'worker', host: 'dsh' });
      await finishGoldfish(e, NIT_REPORT);
      await e.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision: 'FIX', note: 'done' }] });
      e.r.commit('post-review');
      const expectedBaseHead = spawnSync('git', ['--no-optional-locks', 'rev-parse', 'HEAD'], { cwd: e.r.root, encoding: 'utf8' }).stdout.trim();

      const downgraded = await e.tools.ladderAction({ action: 'dispatch_worker', phaseId: ID, mode: 'desktop' });
      expect(downgraded).toMatchObject({
        dispatched: true,
        host: 'dsh',
        model: 'deepseek-flash',
        mode: 'prompt_only',
        requestedMode: 'desktop',
        autoDowngradedToPromptOnly: true,
        dshWebPid: 4242,
        baseHead: expectedBaseHead,
        handoffPath: `.agent/tmp/phase-${ID}-handoff.md`,
        promptPath: `.agent/tmp/phase-${ID}-worker-prompt.txt`,
      });
      expect(String(downgraded.autoPromptOnlyReason)).toContain('4242');
      expect(String(downgraded.launchCommand)).toContain('NODE_OPTIONS=\\"--max-old-space-size=8192\\"');
      expect(e.spawned).toEqual([]);
      expect(existsSync(e.tmp(`phase-${ID}-handoff.md`))).toBe(true);
      expect(existsSync(e.tmp(`phase-${ID}-worker-prompt.txt`))).toBe(true);

      const savedReg = JSON.parse(readFileSync(e.tmp('model-registry.json'), 'utf8'));
      expect(savedReg.activeDispatches.worker).toMatchObject({
        host: 'dsh',
        mode: 'prompt_only',
        baseHead: expectedBaseHead,
        handoffPath: `.agent/tmp/phase-${ID}-handoff.md`,
        promptPath: `.agent/tmp/phase-${ID}-worker-prompt.txt`,
      });
      expect(savedReg.quotaPools.deepseek_api.window5h.remainingPct).toBe(100);
    });

    it('preserves coordinator Grep on GOLDFISH-LOG.md and stage Grep on own report without false breaches in complete_goldfish', async () => {
      const e = setup();
      const dispatched = await e.tools.ladderAction({ action: 'dispatch_goldfish', phaseId: ID, preferredHost: 'claude' });
      expect(dispatched.mode).toBe('claude');
      e.r.write(
        `.agent/tmp/phase-${ID}-goldfish-audit.jsonl`,
        [
          JSON.stringify({ decision: 'allow', conversationId: dispatched.conversationId, tool: 'Grep', args: JSON.stringify({ pattern: ID, path: 'docs/logs/GOLDFISH-LOG.md' }) }),
          JSON.stringify({ decision: 'allow', conversationId: dispatched.conversationId, agentType: 'goldfish-g1', tool: 'Grep', args: JSON.stringify({ pattern: 'G1', path: `.agent/tmp/phase-${ID}-goldfish-G1.md` }) }),
        ].join('\n') + '\n',
      );
      for (const stage of ['G1', 'G2', 'G3', 'G4', 'G5']) {
        e.r.write(`.agent/tmp/phase-${ID}-goldfish-${stage}.md`, `# ${stage}\n0 🔴 Blocker | 0 🟡 Major | 0 🟢 Nit\n`);
      }
      e.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      const done = await e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
      expect(done).toMatchObject({ status: 'complete', passed: true, breaches: [] });
    });
  });

  describe('checkpoints', () => {
    const LADDER = (status: string, extra = ''): string => `## Phase \`${ID}\`: T\n\n* **Status:** ${status}\n${extra}\n`;
    const elephant = async (e: Env) => (await e.tools.ladderQuery({ query: 'elephant_checkpoint', phaseId: ID })).checkpoint;
    const workerAt = async (e: Env) => (await e.tools.ladderQuery({ query: 'worker_checkpoint', phaseId: ID })).checkpoint;

    it('walks the Elephant stages from files and the ladder', async () => {
      const e = setup();
      e.r.write(`docs/ladder/phases/${ID}.md`, LADDER('READY'));
      await expect(elephant(e)).resolves.toBe('STAGE_1_SPEC_AND_CODEFIT');
      e.r.write(`docs/ladder/phases/${ID}.md`, LADDER('READY', '* Code-fit pass 2026-11-07: done'));
      await expect(elephant(e)).resolves.toBe('STAGE_2_DISPATCH_GOLDFISH');
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-gate.json`, '{}');
      await expect(elephant(e)).resolves.toBe('STAGE_3_RESOLVE_GOLDFISH');
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-resolution.json`, '{}');
      await expect(elephant(e)).resolves.toBe('STAGE_4_DISPATCH_WORKER');
      e.r.write(`docs/ladder/phases/${ID}.md`, LADDER('DONE'));
      await expect(e.tools.ladderQuery({ query: 'elephant_checkpoint', phaseId: ID })).resolves.toMatchObject({ checkpoint: 'STAGE_5_DRIFT_AUDIT', audited: false });
      e.r.write('docs/ladder/phases/PX-2.md', `## Phase \`PX-2\`: T\n\n* Drift audit of ${ID}, 2026-11-07: ok\n`);
      await expect(e.tools.ladderQuery({ query: 'elephant_checkpoint', phaseId: ID })).resolves.toMatchObject({ audited: true });
    });

    it('walks the Worker stages, and treats dirty work and a WIP stash as work to continue', async () => {
      const e = setup({ mutationGate: '{"required":true,"failures":["no hardened report"]}' });
      e.r.write(`docs/ladder/phases/${ID}.md`, LADDER('READY'));
      await expect(workerAt(e)).resolves.toBe('W1_START_AND_BASELINE');
      e.r.write(`docs/ladder/phases/${ID}.md`, LADDER('IN_PROGRESS'));
      e.r.commit('ladder');
      await expect(workerAt(e)).resolves.toBe('W1_START_AND_BASELINE');
      e.r.write('src/a.ts', 'export const a = 2;\n');
      await expect(workerAt(e)).resolves.toBe('W2_IMPL_IN_PROGRESS');
      e.r.commit(`feat(${ID}): work`);
      await expect(workerAt(e)).resolves.toBe('W3_MUTATION_GATE');
      e.r.write(`docs/ladder/phases/${ID}.md`, LADDER('DONE'));
      await expect(workerAt(e)).resolves.toBe('W4_CLOSEOUT');
      const clean = setup();
      clean.r.write(`docs/ladder/phases/${ID}.md`, LADDER('IN_PROGRESS'));
      clean.r.write('src/a.ts', 'export const a = 2;\n');
      clean.r.commit(`feat(${ID}): work`);
      await expect(workerAt(clean)).resolves.toBe('W4_CLOSEOUT');
      clean.r.write('src/a.ts', 'export const a = 3;\n');
      spawnSync('git', ['-c', 'user.email=t@example.invalid', '-c', 'user.name=t', 'stash', 'push', '-m', `WIP ${ID}: half done`, '--', 'src/a.ts'], { cwd: clean.r.root });
      await expect(workerAt(clean)).resolves.toBe('W2_IMPL_IN_PROGRESS');
    });

    it('ignores Elephant pre-dispatch docs(<ID>) commits at W1_START_AND_BASELINE, and advances once a Worker commit lands after baseHead', async () => {
      const e = setup({ mutationGate: '{"required":true,"failures":["no hardened report"]}' });
      e.r.write(`docs/ladder/phases/${ID}.md`, LADDER('READY'));
      e.r.write(`docs/audits/${ID}-mutants.json`, '{"schemaVersion":2,"mutants":[]}\n');
      e.r.commit(`docs(${ID}): lock spec and resolve Goldfish review`);
      const baseHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: e.r.root, encoding: 'utf8' }).stdout.trim();
      // Even without activeDispatches.worker, a docs-only pre-dispatch commit stays at W1_START_AND_BASELINE after `ladder start`.
      e.r.write(`docs/ladder/phases/${ID}.md`, LADDER('IN_PROGRESS'));
      await expect(workerAt(e)).resolves.toBe('W1_START_AND_BASELINE');
      // With activeDispatches.worker.baseHead recorded at the pre-dispatch commit, still stays at W1_START_AND_BASELINE.
      await e.tools.ladderAction({ action: 'switch_role', role: 'worker', host: 'dsh' });
      const reg = JSON.parse(readFileSync(join(e.r.root, '.agent/tmp/model-registry.json'), 'utf8'));
      reg.activeDispatches.worker = { model: 'deepseek-flash', host: 'dsh', family: 'deepseek', phaseId: ID, baseHead, ts: new Date().toISOString() };
      writeFileSync(join(e.r.root, '.agent/tmp/model-registry.json'), JSON.stringify(reg, null, 2));
      await expect(workerAt(e)).resolves.toBe('W1_START_AND_BASELINE');
      // Workflow-metadata-only commits after baseHead (docs/ROADMAP.md + README.md) keep checkpoint at W1_START_AND_BASELINE.
      e.r.write('docs/ROADMAP.md', '# Roadmap\n');
      e.r.write('README.md', '# Readme\n');
      spawnSync('git', ['-c', 'user.email=t@example.invalid', '-c', 'user.name=t', 'add', 'docs/ROADMAP.md', 'README.md'], { cwd: e.r.root });
      spawnSync('git', ['-c', 'user.email=t@example.invalid', '-c', 'user.name=t', 'commit', '-q', '-m', `docs(${ID}): refresh roadmap`], { cwd: e.r.root });
      await expect(workerAt(e)).resolves.toBe('W1_START_AND_BASELINE');
      // Once a Worker commits after baseHead (even a deliverable docs-only phase commit), checkpoint advances to W3_MUTATION_GATE.
      e.r.write('docs/architecture.md', '# updated\n');
      e.r.commit(`docs(${ID}): update architecture docs`);
      await expect(workerAt(e)).resolves.toBe('W3_MUTATION_GATE');
    });

    it('names the checkpoint in a resumed Worker prompt', async () => {
      const e = setup();
      e.r.write(`docs/ladder/phases/${ID}.md`, LADDER('IN_PROGRESS'));
      e.r.commit('ladder');
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-gate.json`, JSON.stringify({ findings: [], auditEntries: 1, breaches: [], auditClean: true, logUpdated: true, unparsed: 0, countsMatch: true }));
      e.r.write(`.agent/tmp/phase-${ID}-goldfish-resolution.json`, JSON.stringify({ resolutions: [] }));
      e.r.commit(`feat(${ID}): work`);
      const res = await e.tools.ladderAction({ action: 'dispatch_worker', phaseId: ID });
      expect(res.prompt).toMatch(/Resume from W4_CLOSEOUT/);
    });

    it('gives a new Elephant its checkpoint on either host', async () => {
      const e = setup();
      await expect(e.tools.ladderAction({ action: 'dispatch_elephant', phaseId: ID, preferredHost: 'antigravity' })).resolves.toMatchObject({ dispatched: true, mode: 'desktop', checkpoint: 'STAGE_1_SPEC_AND_CODEFIT' });
      const claudeElephant = await e.tools.ladderAction({ action: 'dispatch_elephant', phaseId: ID, preferredHost: 'claude', approvedModel: 'claude-sonnet-5-6' });
      expect(claudeElephant).toMatchObject({ dispatched: true, mode: 'prompt_only', host: 'claude' });
      expect(claudeElephant.command).toMatch(/^claude --remote-control 'Elephant PX-1' --model claude-sonnet-5-6/);
    });
  });

  it('restore_locks is idempotent', async () => {
    const e = setup();
    await dispatch(e);
    await expect(e.tools.ladderAction({ action: 'restore_locks' })).resolves.toEqual({ restored: ['.agent/tmp/goldfish-lock.json'] });
    await expect(e.tools.ladderAction({ action: 'restore_locks' })).resolves.toEqual({ restored: [] });
  });

  it('graph_semantic runs on the pinned Helium model through the Hub and returns the command without one', async () => {
    const e = setup();
    await expect(e.tools.ladderAction({ action: 'graph_semantic' })).resolves.toMatchObject({ mode: 'desktop', model: 'gemini-helium-low', finalized: false, command: 'npm run graph:semantic' });
    expect(stubCalls(e)[0]).toMatch(/--model=gemini-helium-low/);
    await expect(setup({ hub: false }).tools.ladderAction({ action: 'graph_semantic' })).resolves.toMatchObject({ mode: 'prompt_only', command: 'npm run graph:semantic' });
  });

  describe('Carbon, Neon, Helium, Orchestrator routing & Claude Goldfish effort', () => {
    it('exposes the 20-model Antigravity allowlist and isolates frontier window5h (including Neon) from heliumWindow5h in live Hub sync', async () => {
      expect(MODEL_ALLOWLIST).toEqual([
        'gemini-4-carbon-high',
        'gemini-4-carbon-medium',
        'gemini-4-carbon-low',
        'gemini-4-neon-xhigh',
        'gemini-4-neon-high',
        'gemini-4-neon-medium',
        'gemini-4-neon-low',
        'gemini-4-argon-high',
        'gemini-4-argon-medium',
        'gemini-4-argon-low',
        'gemini-helium-xhigh',
        'gemini-helium-high',
        'gemini-helium-medium',
        'gemini-helium-low',
        'gemini-pro-orchestrator',
        'gemini-pro-orchestrator-neon',
        'gemini-pro-orchestrator-argon',
        'gemini-3.8-flash-high',
        'gemini-3.8-flash-medium',
        'gemini-3.8-flash-low',
      ]);

      const parsed = quotaFromUserStatus({
        userStatus: {
          cascadeModelConfigData: {
            clientModelConfigs: [
              { label: 'Gemini 4 Carbon (High)', modelOrAlias: { model: 'gemini-4-carbon-high' }, quotaInfo: { remainingFraction: 0.2, resetTime: '2026-11-15T00:00:00Z' } },
              { label: 'Gemini 4 Neon (High)', modelId: 'gemini-4-neon-high', quotaInfo: { remainingFraction: 0.22 } },
              { label: 'Gemini 4 Neon (XHigh)', quotaInfo: { remainingFraction: 0.22 } },
              { label: 'Gemini 4 Argon (High)', modelId: 'gemini-4-argon-high', quotaInfo: { remainingFraction: 0.25 } },
              { label: 'Gemini Helium (XHigh)', quotaInfo: { remainingFraction: 0.9, resetTime: '2026-11-15T01:00:00Z' } },
              { label: 'Orchestrator (Carbon)', quotaInfo: { remainingFraction: 0.85 } },
              { label: 'Orchestrator (Neon)', quotaInfo: { remainingFraction: 0.82 } },
              { label: 'Orchestrator (Argon)', quotaInfo: { remainingFraction: 0.8 } },
              { label: 'Gemini 3.8 Flash (Medium)', quotaInfo: { remainingFraction: 0.95 } },
            ],
          },
        },
      });
      expect(parsed).toEqual([
        { model: 'gemini-4-carbon-high', remainingFraction: 0.2, resetTime: '2026-11-15T00:00:00Z' },
        { model: 'gemini-4-neon-high', remainingFraction: 0.22, resetTime: null },
        { model: 'gemini-4-neon-xhigh', remainingFraction: 0.22, resetTime: null },
        { model: 'gemini-4-argon-high', remainingFraction: 0.25, resetTime: null },
        { model: 'gemini-helium-xhigh', remainingFraction: 0.9, resetTime: '2026-11-15T01:00:00Z' },
        { model: 'gemini-pro-orchestrator', remainingFraction: 0.85, resetTime: null },
        { model: 'gemini-pro-orchestrator-neon', remainingFraction: 0.82, resetTime: null },
        { model: 'gemini-pro-orchestrator-argon', remainingFraction: 0.8, resetTime: null },
        { model: 'gemini-3.8-flash-medium', remainingFraction: 0.95, resetTime: null },
      ]);

      const server = createServer((_req, res) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({
          userStatus: {
            cascadeModelConfigData: {
              clientModelConfigs: [
                { label: 'Gemini 4 Neon (High)', quotaInfo: { remainingFraction: 0.1, resetTime: '2026-11-15T00:00:00Z' } },
                { label: 'Gemini 4 Argon (High)', quotaInfo: { remainingFraction: 0.25 } },
                { label: 'Gemini Helium (XHigh)', quotaInfo: { remainingFraction: 0.95, resetTime: '2026-11-15T01:00:00Z' } },
                { label: 'Gemini 3.8 Flash (Medium)', quotaInfo: { remainingFraction: 0.98 } },
              ],
            },
          },
        }));
      });
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      try {
        const e = setup({ port: (server.address() as AddressInfo).port });
        const seeded = defaultRegistry();
        seeded.quotaPools.antigravity_ultra.hydrogenWindow5h = { remainingPct: 42, state: 'normal', lowThresholdPct: 15, resetsAt: null };
        e.r.write('.agent/tmp/model-registry.json', JSON.stringify(seeded));
        const cap = await e.tools.ladderQuery({ query: 'model_capabilities' });
        expect(cap.registry.quotaPools.antigravity_ultra.window5h).toMatchObject({ remainingPct: 10, resetsAt: '2026-11-15T00:00:00Z' });
        expect(cap.registry.quotaPools.antigravity_ultra.heliumWindow5h).toMatchObject({ remainingPct: 95, resetsAt: '2026-11-15T01:00:00Z' });
        expect(cap.registry.quotaPools.antigravity_ultra.hydrogenWindow5h).toBeUndefined();
      } finally {
        server.close();
      }
    });

    it('ranks Carbon High for PHYS-* Elephants and Neon High/XHigh for TOOLS-4 and post-PHYS-3 phases (6A-R..7A), while keeping Helium High for light Workers', async () => {
      for (const role of ['elephant', 'goldfish', 'worker'] as const) {
        const demand = demandFromText({ phaseId: 'PHYS-1B', role, text: 'PHYS-1B: Poisson-Nernst-Planck field solver and WGSL compute' });
        const match = rankModels({ role, demand, preferredHost: 'antigravity' });
        expect(match.primaryMatch.id, role).toBe('gemini-4-carbon-high');
      }

      const pickElephant = (phaseId: string) => {
        const text = readFileSync(join(REPO_ROOT, 'docs/ladder/phases', `${phaseId}.md`), 'utf8');
        expect(text.length, phaseId).toBeGreaterThan(0);
        const hasMutants = existsSync(join(REPO_ROOT, 'docs/audits', `${phaseId}-mutants.json`));
        const demand = demandFromText({ phaseId, role: 'elephant', text, hasMutants });
        return rankModels({ role: 'elephant', demand, preferredHost: 'antigravity' }).primaryMatch;
      };
      expect(pickElephant('PHYS-2B').id).toBe('gemini-4-carbon-high');
      expect(pickElephant('PHYS-3').id).toBe('gemini-4-carbon-high');
      for (const id of ['TOOLS-4', '6A-R', '6.0', '6B', '6C', '6D', 'UX-0', 'UX-1', 'PERF-1', 'REL-0', '7A']) {
        const primary = pickElephant(id);
        expect(['gemini-4-neon-high', 'gemini-4-neon-xhigh'], id).toContain(primary.id);
        expect(primary.family, id).toBe('argon');
      }
      expect(CONFIG.modelCapabilities['gemini-4-neon-high'].estBurn.elephant.window5hPct).toBeLessThan(
        CONFIG.modelCapabilities['gemini-4-carbon-high'].estBurn.elephant.window5hPct * 0.7,
      );

      const lightDemand = demandFromText({ phaseId: 'TOOLS-5', role: 'worker', text: 'TOOLS-5: scripts/ tooling harness, vitest tests and docs sweep (skip G3 and G4)' });
      const lightMatch = rankModels({ role: 'worker', demand: lightDemand, preferredHost: 'antigravity' });
      expect(lightMatch.primaryMatch.id).toBe('gemini-helium-high');

      const dshEnv = setup();
      await finishGoldfish(dshEnv);
      await dshEnv.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision: 'FIX', note: 'done' }] });
      const dshRes = await dshEnv.tools.ladderAction({ action: 'dispatch_worker', phaseId: ID, preferredHost: 'dsh', mode: 'prompt_only' });
      expect(dshRes.model).toBe('deepseek-flash');
      expect(dshRes.prompt).toContain(`status-set ${ID} BLOCKED --no-clip`);
      expect(dshRes.prompt).toContain(`NEVER run \`ladder done ${ID}\``);
    });

    it('excludes Orchestrator from Goldfish suitability and forces promptOnly prompt_only Worker dispatch with zero burn', async () => {
      const gfMatch = rankModels({
        role: 'goldfish',
        demand: demandFromText({ phaseId: 'PX-1', role: 'goldfish', text: 'PX-1: review' }),
        preferredHost: 'antigravity',
      });
      expect(
        gfMatch.fullScorecard
          .filter((c: { id: string }) => c.id.startsWith('gemini-pro-orchestrator'))
          .every((c: { fitScore: number }) => c.fitScore < 0),
      ).toBe(true);

      const e = setup();
      await expect(dispatch(e, { approvedModel: 'gemini-pro-orchestrator' })).rejects.toThrow(/not permitted for role goldfish/);

      const wEnv = setup();
      await finishGoldfish(wEnv);
      await wEnv.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision: 'FIX', note: 'done' }] });
      const beforeCalls = stubCalls(wEnv).length;
      const beforePool = JSON.parse(readFileSync(wEnv.tmp('model-registry.json'), 'utf8')).quotaPools.antigravity_ultra.window5h.remainingPct;
      const wRes = await wEnv.tools.ladderAction({
        action: 'dispatch_worker',
        phaseId: ID,
        approvedModel: 'gemini-pro-orchestrator',
      });
      expect(wRes).toMatchObject({ dispatched: true, mode: 'prompt_only', promptOnly: true, model: 'gemini-pro-orchestrator' });
      expect(stubCalls(wEnv)).toHaveLength(beforeCalls);
      expect(JSON.parse(readFileSync(wEnv.tmp('model-registry.json'), 'utf8')).quotaPools.antigravity_ultra.window5h.remainingPct).toBe(beforePool);
    });

    it('isolates frontier window5h from heliumWindow5h during downgrade gating', () => {
      const reg = defaultRegistry();
      const demand = demandFromText({ phaseId: 'PHYS-1B', role: 'goldfish', text: 'PHYS-1B: semiconductor boundary Poisson relaxation WGSL compute' });
      const match = rankModels({ role: 'goldfish', demand, preferredHost: 'antigravity' });
      reg.quotaPools.antigravity_ultra.window5h = { remainingPct: 0.4, state: 'normal', lowThresholdPct: 15, resetsAt: null };
      reg.quotaPools.antigravity_ultra.heliumWindow5h = { remainingPct: 95, state: 'normal', lowThresholdPct: 15, resetsAt: null };
      const withHelium = evaluateQuotaApprovalGate({ role: 'goldfish', phaseId: 'PHYS-1B', match, pools: reg.quotaPools });
      expect(withHelium.allowed).toBe(false);
      expect(withHelium.payload.options.downgrade).toMatchObject({ viable: true, state: 'normal', model: 'gemini-helium-xhigh' });

      reg.quotaPools.antigravity_ultra.heliumWindow5h.remainingPct = 0.2;
      const heliumLow = evaluateQuotaApprovalGate({ role: 'goldfish', phaseId: 'PHYS-1B', match, pools: reg.quotaPools });
      expect(heliumLow.allowed).toBe(false);
      expect(heliumLow.payload.options.downgrade).toMatchObject({ viable: true, state: 'low', model: 'gemini-3.8-flash-medium' });
    });

    it('passes --effort and asymmetric per-stage efforts for Claude Goldfish, hard-caps Opus <= high, and supports goldfishEffort overrides', async () => {
      expect(resolveGoldfishEffort({ id: 'PHYS-1B', stages: ['G1', 'G2', 'G3', 'G4', 'G5'], profile: 'physics', model: 'claude-opus-5-6' })).toEqual({
        coordinator: 'low',
        G1: 'medium',
        G2: 'high',
        G3: 'high',
        G4: 'high',
        G5: 'medium',
      });
      expect(resolveGoldfishEffort({ id: 'PX-1', stages: ['G1', 'G2', 'G3', 'G4', 'G5'], profile: 'standard', model: 'claude-opus-5-6' })).toEqual({
        coordinator: 'low',
        G1: 'medium',
        G2: 'high',
        G3: 'medium',
        G4: 'high',
        G5: 'medium',
      });
      expect(resolveGoldfishEffort({
        id: 'PHYS-2A',
        stages: ['G1', 'G2', 'G3', 'G4', 'G5'],
        profile: 'physics',
        model: 'claude-opus-5-6',
        goldfishEffort: { coordinator: 'max', G1: 'low', G2: 'xhigh', G3: 'max', G4: 'max', G5: 'xhigh' },
      })).toEqual({
        coordinator: 'high',
        G1: 'low',
        G2: 'high',
        G3: 'high',
        G4: 'high',
        G5: 'high',
      });
      expect(capClaudeEffort('max', 'claude-opus-5-6')).toBe('high');
      expect(capClaudeEffort('xhigh', 'claude-opus-5-6')).toBe('high');
      expect(capClaudeEffort('max', 'claude-opus-custom')).toBe('high');
      expect(capClaudeEffort('low', 'claude-opus-5-6')).toBe('low');

      expect(resolveGoldfishEffort({ id: 'PX-1', stages: ['G1', 'G2', 'G3', 'G4', 'G5'], profile: 'standard', model: 'claude-sonnet-5-6' })).toEqual({
        coordinator: 'medium',
        G1: 'high',
        G2: 'xhigh',
        G3: 'high',
        G4: 'xhigh',
        G5: 'high',
      });
      expect(resolveGoldfishEffort({
        id: 'PX-1',
        stages: ['G1', 'G2', 'G3', 'G4', 'G5'],
        profile: 'standard',
        model: 'claude-sonnet-5-6',
        goldfishEffort: { coordinator: 'high', G3: 'max' },
      })).toMatchObject({ coordinator: 'high', G1: 'high', G2: 'xhigh', G3: 'max' });
      expect(capClaudeEffort('max', 'claude-sonnet-5-6')).toBe('max');

      const agents = goldfishAgents({ id: 'PHYS-1B', stages: ['G1', 'G2', 'G3', 'G4', 'G5'], root: '/tmp/ec', profile: 'physics', model: 'claude-opus-5-6' });
      expect(agents['goldfish-g1'].effort).toBe('medium');
      expect(agents['goldfish-g2'].effort).toBe('high');
      expect(agents['goldfish-g3'].effort).toBe('high');
      expect(agents['goldfish-g4'].effort).toBe('high');
      expect(agents['goldfish-g5'].effort).toBe('medium');

      const opusE = setup();
      const opusRes = await dispatch(opusE, {
        preferredHost: 'claude',
        approvedModel: 'claude-opus-5-6',
        goldfishEffort: { coordinator: 'max', G2: 'xhigh', G3: 'max', G4: 'max' },
      });
      expect(opusRes.efforts).toEqual({
        coordinator: 'high',
        G1: 'medium',
        G2: 'high',
        G3: 'high',
        G4: 'high',
        G5: 'medium',
      });
      expect(opusE.spawned[0]).toContain("'--effort' 'high'");
      expect(opusE.spawned[0]).not.toMatch(/\b(?:max|xhigh)\b/);

      const e = setup();
      await dispatch(e, { preferredHost: 'claude', goldfishEffort: { coordinator: 'high', G2: 'max' } });
      expect(e.spawned[0]).toContain("'--effort' 'high'");
      const defaultE = setup();
      await dispatch(defaultE, { preferredHost: 'claude' });
      expect(defaultE.spawned[0]).toContain("'--effort' 'medium'");
    });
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

describe('verifyLadderFirewall and expandPhaseRefs', () => {
  let repo: TmpRepo | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
  });

  const makeIndex = (rows: Array<{ id: string; status: string; up?: string; down?: string }>): string =>
    [
      '# Ladder Index',
      '',
      '## Master Execution Matrix',
      '',
      '| Order | Phase | Status | Title | Up | Down | Model | Mode | Effort |',
      '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
      ...rows.map(
        (r, i) => `| **${i + 1}** | **\`${r.id}\`** | \`${r.status}\` | Title ${r.id} | ${r.up ?? '—'} | ${r.down ?? '—'} | M | \`Normal\` | \`Low\` |`,
      ),
      '',
    ].join('\n');

  const makePhase = (id: string, status: string, up = '—', down = '—'): string =>
    [
      `## Phase \`${id}\`: Title ${id}`,
      '',
      `* **Phase ID:** \`${id}\``,
      `* **Status:** ${status}`,
      `* **Depends On (Upstream):** ${up}`,
      `* **Depended On By (Downstream):** ${down}`,
      '* **Functional Description:**',
      `  * Spec for ${id}.`,
      '* **Architectural / Design Description:**',
      '  * Arch.',
      '* **Prompt Metadata:**',
      '  * **Model:** `M` | **Mode:** `Normal` | **Effort:** `Low` | **Budget:** `< 10 tasks`',
      '* **Prompt for the Implementation Agent:**',
      '  ```markdown',
      '  1. Do it.',
      '  ```',
      '* **Missing Information / TODOs:**',
      `  * **Checkpoint \`${id}-1\`:** Initial note.`,
      '',
    ].join('\n');

  const seed = (): { r: TmpRepo; baseHead: string } => {
    const r = makeTmpRepo({
      files: {
        'docs/ladder/INDEX.md': makeIndex([
          { id: 'P1', status: 'READY', up: '—', down: '`P2`' },
          { id: 'P2', status: 'BLOCKED', up: '`P1`', down: '—' },
          { id: 'P3', status: 'READY', up: '—', down: '—' },
        ]),
        'docs/ladder/phases/P1.md': makePhase('P1', 'READY', '—', '`P2`'),
        'docs/ladder/phases/P2.md': makePhase('P2', 'BLOCKED (P1)', '`P1`', '—'),
        'docs/ladder/phases/P3.md': makePhase('P3', 'READY', '—', '—'),
      },
    });
    repo = r;
    const baseHead = spawnSync('git', ['--no-optional-locks', 'rev-parse', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).stdout.trim();
    return { r, baseHead };
  };

  it('matches scripts/ladder.ts extractReferencedPhaseIds across single IDs, ranges and bare tokens', () => {
    const orderedIds = ['5A', '5B', '5C', '5D', '6A', '6B'];
    const fakePhases = parseLadder(orderedIds.map((id) => makePhase(id, 'DONE')).join('\n---\n'));
    for (const spec of ['`5A`–`5C`', '`5A`..`5D`', '`5B`-`5D`', '5A–5C', '`5A`, `6B`', '—', '`UNKNOWN`', '`6A`–`5A`']) {
      expect(expandPhaseRefs(spec, orderedIds), spec).toEqual(extractReferencedPhaseIds(spec, fakePhases));
    }
  });

  it('allows active status/note, INDEX status-only, and direct downstream BLOCKED->READY promotion + note', () => {
    const { r, baseHead } = seed();
    r.write(
      'docs/ladder/INDEX.md',
      makeIndex([
        { id: 'P1', status: 'DONE', up: '—', down: '`P2`' },
        { id: 'P2', status: 'READY', up: '`P1`', down: '—' },
        { id: 'P3', status: 'READY', up: '—', down: '—' },
      ]),
    );
    r.write(
      'docs/ladder/phases/P1.md',
      makePhase('P1', 'DONE', '—', '`P2`').replace('Initial note.', 'Initial note.\n  * **[Handoff Note]:** Done cleanly.'),
    );
    r.write(
      'docs/ladder/phases/P2.md',
      makePhase('P2', 'READY', '`P1`', '—').replace('Initial note.', 'Initial note.\n  * **[Handoff Note]:** Downstream interface ready.'),
    );
    expect(verifyLadderFirewall(r.root, baseHead, 'P1')).toEqual({
      ladderFirewallClean: true,
      ladderFirewallViolations: [],
    });
  });

  it('rejects downstream non-READY status, unrelated phase edits, INDEX column/unrelated-row edits, and spec tampering', () => {
    const { r, baseHead } = seed();
    // 1. Downstream non-READY status change
    r.write('docs/ladder/phases/P2.md', makePhase('P2', 'IN_PROGRESS', '`P1`', '—'));
    expect(verifyLadderFirewall(r.root, baseHead, 'P1').ladderFirewallClean).toBe(false);

    // 2. Unrelated phase edit
    r.write('docs/ladder/phases/P2.md', makePhase('P2', 'BLOCKED (P1)', '`P1`', '—'));
    r.write('docs/ladder/phases/P3.md', makePhase('P3', 'DONE', '—', '—'));
    expect(verifyLadderFirewall(r.root, baseHead, 'P1').ladderFirewallViolations.join('\n')).toMatch(/non-downstream phase file: docs\/ladder\/phases\/P3\.md/);

    // 3. INDEX unrelated row / column edit
    r.write('docs/ladder/phases/P3.md', makePhase('P3', 'READY', '—', '—'));
    r.write(
      'docs/ladder/INDEX.md',
      makeIndex([
        { id: 'P1', status: 'READY', up: '—', down: '`P2`' },
        { id: 'P2', status: 'BLOCKED', up: '`P1`', down: '—' },
        { id: 'P3', status: 'DONE', up: '—', down: '—' },
      ]),
    );
    expect(verifyLadderFirewall(r.root, baseHead, 'P1').ladderFirewallClean).toBe(false);

    // 4. baseHead allowlist tamper (adding P3 to P1's downstream in working tree cannot unlock P3)
    r.write('docs/ladder/INDEX.md', makeIndex([
      { id: 'P1', status: 'READY', up: '—', down: '`P2`, `P3`' },
      { id: 'P2', status: 'BLOCKED', up: '`P1`', down: '—' },
      { id: 'P3', status: 'READY', up: '—', down: '—' },
    ]));
    r.write('docs/ladder/phases/P1.md', makePhase('P1', 'READY', '—', '`P2`, `P3`'));
    r.write('docs/ladder/phases/P3.md', makePhase('P3', 'READY', '—', '—').replace('Initial note.', 'Initial note.\n  * **[Handoff Note]:** sneaked.'));
    const tamper = verifyLadderFirewall(r.root, baseHead, 'P1');
    expect(tamper.ladderFirewallClean).toBe(false);
    expect(tamper.ladderFirewallViolations.join('\n')).toMatch(/non-downstream phase file: docs\/ladder\/phases\/P3\.md/);

    // 5. Spec tamper in active phase
    r.write('docs/ladder/phases/P3.md', makePhase('P3', 'READY', '—', '—'));
    r.write('docs/ladder/INDEX.md', makeIndex([
      { id: 'P1', status: 'READY', up: '—', down: '`P2`' },
      { id: 'P2', status: 'BLOCKED', up: '`P1`', down: '—' },
      { id: 'P3', status: 'READY', up: '—', down: '—' },
    ]));
    r.write('docs/ladder/phases/P1.md', makePhase('P1', 'READY', '—', '`P2`').replace('Spec for P1.', 'Weakened spec.'));
    expect(verifyLadderFirewall(r.root, baseHead, 'P1').ladderFirewallViolations.join('\n')).toContain('Weakened spec.');
  });

  it('fails closed on untracked/added/deleted ladder files and on absent baseHead ladder/phase', () => {
    const { r, baseHead } = seed();
    // Untracked file under docs/ladder/
    r.write('docs/ladder/phases/ROGUE.md', makePhase('ROGUE', 'READY'));
    expect(verifyLadderFirewall(r.root, baseHead, 'P1').ladderFirewallViolations.join('\n')).toMatch(/Untracked file under ladder/);
    rmSync(join(r.root, 'docs/ladder/phases/ROGUE.md'));

    // Deleted phase file
    rmSync(join(r.root, 'docs/ladder/phases/P3.md'));
    expect(verifyLadderFirewall(r.root, baseHead, 'P1').ladderFirewallViolations.join('\n')).toMatch(/Disallowed ladder file change \(D\)/);
    r.write('docs/ladder/phases/P3.md', makePhase('P3', 'READY'));

    // Absent activePhaseId at baseHead
    expect(verifyLadderFirewall(r.root, baseHead, 'MISSING').ladderFirewallViolations.join('\n')).toMatch(/git show .*MISSING\.md failed/);

    // Added tracked file under docs/ladder/
    r.write('docs/ladder/phases/NEW.md', makePhase('NEW', 'READY'));
    r.commit('add rogue phase');
    expect(verifyLadderFirewall(r.root, baseHead, 'P1').ladderFirewallViolations.join('\n')).toMatch(/Disallowed ladder file change \(A\)/);

    // Pre-split baseHead (no docs/ladder/INDEX.md)
    const preSplit = makeTmpRepo({ files: { 'docs/IMPLEMENTATION-LADDER.md': '# old\n' } });
    try {
      const oldHead = spawnSync('git', ['--no-optional-locks', 'rev-parse', 'HEAD'], { cwd: preSplit.root, encoding: 'utf8' }).stdout.trim();
      expect(verifyLadderFirewall(preSplit.root, oldHead, 'P1').ladderFirewallViolations.join('\n')).toMatch(/git show .*INDEX\.md failed/);
    } finally {
      preSplit.cleanup();
    }
  });
});

describe('goldfishDecision', () => {
  const lock = { phaseId: 'PX-1' };
  const read = (Path: string) => goldfishDecision({ name: 'read_file', args: { Path } }, lock, '/repo').decision;
  const shell = (CommandLine: string) => goldfishDecision({ name: 'run_command', args: { CommandLine } }, lock, '/repo').decision;

  it('denies every path the contract forbids', () => {
    for (const p of ['docs/IMPLEMENTATION-LADDER.md', 'docs/ladder', 'docs/ladder/INDEX.md', 'docs/ladder/phases/PX-1.md', 'docs\\ladder\\INDEX.md', 'docs/logs/ELEPHANT-LOG.md', 'docs/logs/WORKER-LOG.md', 'x/references/elephant-contract.md', 'x/references/worker-contract.md', 'artifacts/elephant-pack-latest.md', 'scripts/elephant-pack-latest.md', '/home/u/.gemini/antigravity/brain/1/t.jsonl', '.agent/tmp/phase-PX-1-handoff.md', '.agent/tmp/phase-OTHER-slice.md', '.agent/tmp/phase-OTHER-goldfish.md']) {
      expect(read(p), p).toBe('deny');
    }
  });

  it('allows the phase own files and ordinary code', () => {
    for (const p of ['.agent/tmp/phase-PX-1-slice.md', '.agent/tmp/phase-PX-1-goldfish-prompt.md', '.agent/tmp/phase-PX-1-goldfish.md', '.agent/tmp/phase-PX-1-goldfish-2.md', 'AGENTS.md', 'src/webgpu/engine.ts', 'scripts/ladder.ts', 'tests/scripts/ladder-cli.test.ts', 'scripts/elephant-pack.ts', 'docs/adr/0021-x.md', 'x/references/goldfish-contract.md']) {
      expect(read(p), p).toBe('allow');
    }
  });

  it('denies git history inspection and recursive reads of docs/', () => {
    for (const c of ['git show HEAD:x', 'git --no-optional-locks show HEAD~1', 'git log -p', 'git log --patch -- x', 'git cat-file -p HEAD:x', 'git grep foo', 'git archive HEAD', 'grep -r foo docs/', 'rg foo docs', 'cat docs/IMPLEMENTATION-LADDER.md', 'cat docs/ladder/INDEX.md', 'ls docs/ladder', 'chmod 644 x', 'rm .agent/tmp/goldfish-lock.json', 'cat .agent/tmp/phase-PX-1-goldfish-audit.jsonl']) {
      expect(shell(c), c).toBe('deny');
    }
  });

  it('allows ordinary commands', () => {
    for (const c of ['git status', 'git log --oneline -5', 'grep -rn foo src/', 'npm run typecheck', 'pwd', 'cat docs/adr/0021-x.md']) {
      expect(shell(c), c).toBe('allow');
    }
  });

  it('ignores free text but keeps guarding path arguments on the same call', () => {
    const decide = (name: string, args: Record<string, unknown>) => goldfishDecision({ name, args }, lock, '/repo').decision;
    expect(decide('invoke_subagent', { Prompt: 'Never open docs/IMPLEMENTATION-LADDER.md or phase-OTHER-slice.md' })).toBe('allow');
    expect(decide('write_file', { Path: '.agent/tmp/phase-PX-1-goldfish.md', Content: 'Never open docs/logs/ELEPHANT-LOG.md or hooks.json' })).toBe('allow');
    expect(decide('send_message', { Message: 'x elephant-contract y' })).toBe('allow');
    expect(decide('write_file', { Path: 'docs/IMPLEMENTATION-LADDER.md', Content: 'x' })).toBe('deny');
    expect(decide('write_file', { Path: '.agents/hooks.json', Content: 'x' })).toBe('deny');
    expect(decide('invoke_subagent', { Prompt: 'x', Task: 'docs/IMPLEMENTATION-LADDER.md' })).toBe('deny');
  });

  it('allows stage files for the locked phase only', () => {
    expect(read('.agent/tmp/phase-PX-1-goldfish-G3.md')).toBe('allow');
    expect(read('.agent/tmp/phase-OTHER-goldfish-G3.md')).toBe('deny');
    expect(read('.agent/tmp/phase-PX-1-goldfish-G9.md')).toBe('deny');
  });

  it('lets read_file open only the session own spilled output', () => {
    const own = 'c70ae38e-4cb7';
    const base = `/home/u/.gemini/antigravity/brain/${own}/.system_generated`;
    const spill = (Path: string, name = 'read_file', id: string | null = own) => goldfishDecision({ name, args: { Path } }, lock, '/repo', id).decision;
    expect(spill(`${base}/steps/25/output.txt`)).toBe('allow');
    expect(spill(`${base}/logs/transcript_full.jsonl`)).toBe('deny');
    expect(spill(`${base}/steps/25/output.txt/../../logs/transcript.jsonl`)).toBe('deny');
    expect(spill(`${base}/steps/../logs/output.txt`)).toBe('deny');
    expect(spill(`/home/u/.gemini/antigravity/brain/fb91f397-aaaa/.system_generated/steps/7/output.txt`)).toBe('deny');
    expect(spill(`${base}/steps/25/output.txt`, 'read_file', null)).toBe('deny');
    expect(spill(`${base}/steps/25/output.txt`, 'write_file')).toBe('deny');
    expect(goldfishDecision({ name: 'run_command', args: { CommandLine: `cat ${base}/steps/25/output.txt` } }, lock, '/repo', own).decision).toBe('deny');
  });

  it('confines search tools to code and stable docs', () => {
    const search = (SearchPath: string) => goldfishDecision({ name: 'grep_search', args: { SearchPath } }, lock, '/repo').decision;
    expect(search('/repo/src')).toBe('allow');
    expect(search('/repo/bench')).toBe('allow');
    expect(search('/repo/feasibility')).toBe('deny');
    expect(search('/repo/docs/adr')).toBe('allow');
    expect(search('/repo/docs/KNOWN-INCONSISTENCIES.md')).toBe('allow');
    expect(search('/repo/docs/CURRICULUM-GEOMETRIES.md')).toBe('allow');
    expect(search('/repo/docs/CURRICULUM-GEOMETRIES.md.bak')).toBe('deny');
    expect(search('/repo/.github/workflows/ci.yml')).toBe('allow');
    expect(search('/repo/artifacts/long/lesson-contracts.json')).toBe('allow');
    expect(search('/repo/package.json')).toBe('allow');
    expect(search('/repo/tsconfig.json')).toBe('allow');
    expect(search('/repo/vitest.config.ts')).toBe('allow');
    expect(search('/repo/vitest.gpu.config.ts')).toBe('allow');
    expect(search('/repo/docs/KNOWN-INCONSISTENCIES.md.bak')).toBe('deny');
    expect(search('/repo/docs/audits')).toBe('deny');
    expect(search('/repo/docs/audits/GPU-ONLY-1-mutants.json')).toBe('allow');
    expect(search('/repo/docs/audits/GPU-ONLY-1-mutation-report.json')).toBe('deny');
    expect(search('/repo/.agents/tools/repo-tools/src/core.mjs')).toBe('allow');
    expect(search('/repo/AGENTS.md')).toBe('allow');
    expect(search('/repo/index.html')).toBe('allow');
    expect(search('/repo/docs/llms.txt')).toBe('allow');
    expect(search('/repo/.claude/settings.json')).toBe('allow');
    expect(search('/repo/.agents/hooks.json')).toBe('allow');
    expect(search('/repo/docs/IMPLEMENTATION-LADDER.md')).toBe('deny');
    expect(search('/repo')).toBe('deny');
    expect(search('/repo/docs')).toBe('deny');
  });

  it('allows reading/grepping tracked guard/hook/settings files while denying writes and shell tampering', () => {
    for (const file of ['scripts/goldfish-guard.mjs', '.agents/hooks.json', '.claude/settings.json']) {
      expect(read(file), `read_file ${file}`).toBe('allow');
      expect(goldfishDecision({ name: 'grep_search', args: { SearchPath: file } }, lock, '/repo').decision, `grep ${file}`).toBe('allow');
      expect(goldfishDecision({ name: 'write_file', args: { Path: file, Content: 'x' } }, lock, '/repo').decision, `write ${file}`).toBe('deny');
      expect(shell(`cat ${file}`), `shell ${file}`).toBe('deny');
    }
    for (const state of ['.agent/tmp/goldfish-lock.json', '.agent/tmp/phase-PX-1-goldfish-audit.jsonl', '.agent/tmp/phase-PX-1-goldfish-done.json', '.agent/tmp/model-registry.json']) {
      expect(read(state), `read_file ${state}`).toBe('deny');
    }
  });

  it('allows Antigravity grep_search on own phase files while denying Glob/LS on .agent/tmp/', () => {
    for (const p of ['.agent/tmp/phase-PX-1-slice.md', '.agent/tmp/phase-PX-1-goldfish-prompt.md', '.agent/tmp/phase-PX-1-goldfish.md', '.agent/tmp/phase-PX-1-goldfish-2.md', '.agent/tmp/phase-PX-1-goldfish-G1.md']) {
      expect(goldfishDecision({ name: 'grep_search', args: { SearchPath: p } }, lock, '/repo').decision, p).toBe('allow');
    }
    expect(goldfishDecision({ name: 'grep_search', args: { SearchPath: '.agent/tmp' } }, lock, '/repo').decision).toBe('deny');
    expect(goldfishDecision({ name: 'Glob', args: { pattern: '.agent/tmp/phase-PX-1-slice.md' } }, lock, '/repo').decision).toBe('deny');
  });
});

describe('goldfishDecision on Claude Code tools', () => {
  const lock = { phaseId: 'PX-1' };
  const verdict = (name: string, args: Record<string, unknown>) => goldfishDecision({ name, args }, lock, REPO_ROOT).decision;

  it('reads Claude argument names, and ignores free text', () => {
    expect(verdict('Read', { file_path: 'docs/IMPLEMENTATION-LADDER.md' })).toBe('deny');
    expect(verdict('Bash', { command: 'git show HEAD~1:src/a.ts' })).toBe('deny');
    expect(verdict('Write', { file_path: '.agent/tmp/phase-PX-1-goldfish-G1.md', content: 'the IMPLEMENTATION-LADDER is not read' })).toBe('allow');
    expect(verdict('Edit', { file_path: 'docs/logs/GOLDFISH-LOG.md', old_string: 'WORKER-LOG', new_string: 'x' })).toBe('allow');
  });

  it('denies Claude transcripts, memory and the model registry while letting stages read settings/guard/hooks', () => {
    for (const file_path of ['/home/u/.claude/projects/x/abc.jsonl', '/home/u/.claude/projects/x/memory/MEMORY.md', '.agent/tmp/model-registry.json']) expect(verdict('Read', { file_path }), file_path).toBe('deny');
    for (const file_path of ['.claude/settings.json', 'scripts/goldfish-guard.mjs', '.agents/hooks.json']) {
      expect(verdict('Read', { file_path }), `Read ${file_path}`).toBe('allow');
      expect(verdict('Write', { file_path, content: 'x' }), `Write ${file_path}`).toBe('deny');
      expect(verdict('Bash', { command: `cat ${file_path}` }), `Bash ${file_path}`).toBe('deny');
    }
  });

  it('confines writes to the phase stage files and the Goldfish log', () => {
    expect(verdict('Write', { file_path: 'src/ui/app.ts', content: 'x' })).toBe('deny');
    expect(verdict('Edit', { file_path: 'tests/a.test.ts', new_string: 'x' })).toBe('deny');
    expect(verdict('Write', { file_path: join(REPO_ROOT, '.agent/tmp/phase-PX-1-goldfish-G2.md'), content: 'x' })).toBe('allow');
    expect(verdict('Write', { file_path: '.agent/tmp/phase-PX-1-goldfish-resolution.json', content: 'x' })).toBe('deny');
    expect(verdict('Write', { file_path: '.agent/tmp/phase-PX-1-goldfish-done.json', content: 'x' })).toBe('deny');
  });

  it('confines Grep, Glob and LS to the searchable roots', () => {
    expect(verdict('Grep', { pattern: 'x', path: 'src' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: 'bench' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: 'feasibility' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'x', path: 'package.json' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: 'tsconfig.json' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: 'vitest.config.ts' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: 'vitest.gpu.config.ts' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: '.github/workflows/ci.yml' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: 'artifacts/long/lesson-contracts.json' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: '.agents/tools' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: '.claude/settings.json' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: '.agents/hooks.json' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: 'AGENTS.md' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: 'docs/audits' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'x', path: 'docs/audits/GPU-ONLY-1-mutants.json' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: 'docs/audits/GPU-ONLY-1-mutation-report.json' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'x' })).toBe('deny');
    expect(verdict('Glob', { pattern: 'docs/**' })).toBe('deny');
    expect(verdict('Glob', { pattern: 'docs/audits/*.json' })).toBe('deny');
    expect(verdict('Glob', { pattern: '*-mutants.json', path: 'docs/audits' })).toBe('allow');
    expect(verdict('Glob', { pattern: '*-mutants.json', path: 'docs/audits/' })).toBe('allow');
    expect(verdict('Glob', { pattern: 'docs/audits/*-mutants.json', path: 'docs/audits' })).toBe('allow');
    expect(verdict('Glob', { pattern: 'docs/audits/*-mutants.json', path: 'docs/audits/' })).toBe('allow');
    expect(verdict('Glob', { pattern: '**/*-mutants.json', path: 'docs/audits/' })).toBe('allow');
    expect(verdict('Glob', { pattern: '{GPU-ONLY-1,PHYS-1C}-mutants.json', path: 'docs/audits' })).toBe('allow');
    expect(verdict('Glob', { pattern: '*-mutation-report.json', path: 'docs/audits' })).toBe('deny');
    expect(verdict('Glob', { pattern: '{*-mutants.json,*-mutation-report.json}', path: 'docs/audits' })).toBe('deny');
    expect(verdict('Glob', { pattern: '*', path: 'docs/audits/' })).toBe('deny');
    expect(verdict('Glob', { pattern: '*.json', path: 'docs/audits/' })).toBe('deny');
    expect(verdict('Glob', { pattern: 'tsconfig*.json' })).toBe('allow');
    expect(verdict('Glob', { pattern: 'vitest*.config.ts' })).toBe('allow');
    expect(verdict('Glob', { pattern: 'AGENTS.md' })).toBe('allow');
    expect(verdict('Glob', { pattern: '.agents/tools/**' })).toBe('allow');
    expect(verdict('Glob', { pattern: 'bench/*.ts' })).toBe('allow');
    expect(verdict('Glob', { pattern: 'feasibility/**/*.ts' })).toBe('deny');
    expect(verdict('Glob', { pattern: '**/*.ts', path: 'src' })).toBe('allow');
    expect(verdict('Glob', { pattern: '../docs/*', path: 'src' })).toBe('deny');
    expect(verdict('LS', { path: 'docs' })).toBe('deny');
    expect(verdict('LS', { path: 'docs/logs' })).toBe('deny');
  });

  it('scopes a Glob by its path and pattern together, scopes Grep on repo-root or docs/audits by safe glob, and never lets a Grep regex widen its scope', () => {
    expect(verdict('Glob', { pattern: 'src/ui/*.ts' })).toBe('allow');
    expect(verdict('Glob', { pattern: 'src/ui/*.ts', path: REPO_ROOT })).toBe('allow');
    expect(verdict('Glob', { pattern: 'docs/**', path: REPO_ROOT })).toBe('deny');
    expect(verdict('Glob', { pattern: '**/*.md' })).toBe('deny');
    expect(verdict('Glob', { pattern: '{src,docs}/**' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'src/ui' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'a..b', path: 'src' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'P1', path: 'docs/audits', glob: '*-mutants.json' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'P1', path: 'docs/audits/', glob: 'docs/audits/*-mutants.json' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'P1', path: 'docs/audits', glob: '{GPU-ONLY-1,GPU-ONLY-2,PHYS-1C}-mutants.json' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'P1', path: 'docs/audits', glob: '*-mutation-report.json' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'P1', path: 'docs/audits', glob: '{*-mutants.json,*-mutation-report.json}' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'P1', path: 'docs/audits', glob: '*' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'P1', path: 'docs/audits', glob: '*.json' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'x', path: '.', glob: 'src/**/*.ts' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', glob: 'vitest*.config.ts' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', path: '.', glob: 'docs/**' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'x', path: '.', glob: '{src,docs}/**' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'x', path: 'docs/audits', glob: '../IMPLEMENTATION-LADDER.md' })).toBe('deny');
  });

  it('allows forbidden stems in Grep/grep_search content regexes on allowed roots while keeping path, glob, Includes and Glob pattern guarded', () => {
    const stageLock = { phaseId: 'PX-1', sessionId: 'sess-1', stages: ['G1'] };
    const stageVerdict = (name: string, args: Record<string, unknown>) =>
      goldfishDecision({ name, args }, stageLock, REPO_ROOT, 'sess-1', 'goldfish-g1').decision;
    const coordVerdict = (name: string, args: Record<string, unknown>) =>
      goldfishDecision({ name, args }, stageLock, REPO_ROOT, 'sess-1', null).decision;

    expect(verdict('Grep', { pattern: 'IMPLEMENTATION-LADDER|docs/ladder|elephant-pack', path: 'scripts/ladder.ts' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'goldfish-lock|GOLDFISH-LOG', path: 'scripts/goldfish-guard.mjs' })).toBe('allow');
    expect(stageVerdict('Grep', { pattern: 'IMPLEMENTATION-LADDER|docs/ladder', path: 'tests/scripts' })).toBe('allow');
    expect(stageVerdict('Grep', { pattern: 'GOLDFISH-LOG', path: 'scripts/goldfish-guard.mjs' })).toBe('allow');
    expect(verdict('grep_search', { Query: 'docs/ladder/INDEX.md', SearchPath: join(REPO_ROOT, 'scripts') })).toBe('allow');

    // Path, glob, Includes, Glob pattern and coordinator scope remain fail-closed.
    expect(verdict('Grep', { pattern: 'IMPLEMENTATION-LADDER', path: 'docs/ladder/INDEX.md' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'IMPLEMENTATION-LADDER', path: 'docs' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'IMPLEMENTATION-LADDER' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'x', path: '.', glob: 'docs/ladder/**' })).toBe('deny');
    expect(verdict('grep_search', { Query: 'x', SearchPath: join(REPO_ROOT, 'docs/ladder') })).toBe('deny');
    expect(verdict('grep_search', { Query: 'x', SearchPath: join(REPO_ROOT, 'scripts'), Includes: ['../docs/ladder/**'] })).toBe('deny');
    expect(stageVerdict('Grep', { pattern: 'x', path: 'docs/logs/GOLDFISH-LOG.md' })).toBe('deny');
    expect(verdict('Glob', { pattern: 'docs/ladder/**' })).toBe('deny');
    expect(verdict('Glob', { pattern: 'docs/IMPLEMENTATION-LADDER.md' })).toBe('deny');
    expect(coordVerdict('Grep', { pattern: 'docs/ladder', path: 'scripts/ladder.ts' })).toBe('deny');
  });

  it('expands bounded single-level brace globs only when every branch stays in the searchable roots', () => {
    for (const pattern of ['{src,tests}/**/*.ts', 'src/**/*.{ts,tsx}', '{src,tests,scripts}/**/*.{ts,mjs}', 'index.html']) {
      expect(verdict('Glob', { pattern }), pattern).toBe('allow');
      expect(verdict('Grep', { pattern: 'x', glob: pattern }), `Grep ${pattern}`).toBe('allow');
    }
    for (const args of [
      { pattern: '{src,docs}/**' },
      { pattern: 'src/**,docs/**' },
      { pattern: 'src/** docs/logs/**' },
      { pattern: '../**' },
      { pattern: '../**', path: 'src' },
      { pattern: '{{src,tests}}/**' },
      { pattern: '!docs/**' },
      { pattern: 'docs/audits/*-mutation-report.json' },
      { pattern: '.agent/tmp/**' },
    ]) {
      expect(verdict('Glob', args), JSON.stringify(args)).toBe('deny');
    }
    expect(verdict('Grep', { pattern: 'x', path: '.', glob: '{src,docs}/**' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'x', path: 'src', glob: '../**' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'x', path: 'src', glob: '*.{ts,docs}' })).toBe('allow');
    expect(verdict('Grep', { pattern: 'x', glob: '!docs/**' })).toBe('deny');
    expect(verdict('Grep', { pattern: 'x', glob: 'docs/audits/*-mutation-report.json' })).toBe('deny');
  });

  it('confines Antigravity write tools as it does Claude ones', () => {
    expect(verdict('write_file', { Path: 'src/ui/app.ts', Content: 'x' })).toBe('deny');
    expect(verdict('write_to_file', { TargetFile: 'scripts/x.mjs', CodeContent: 'x' })).toBe('deny');
    expect(verdict('write_file', { Path: join(REPO_ROOT, '.agent/tmp/phase-PX-1-goldfish-G3.md'), Content: 'x' })).toBe('allow');
    expect(verdict('replace_file_content', { TargetFile: 'docs/logs/GOLDFISH-LOG.md' })).toBe('allow');
    expect(verdict('multi_replace_file_content', { TargetFile: 'tests/a.test.ts' })).toBe('deny');
    expect(verdict('read_file', { Path: 'src/ui/app.ts' })).toBe('allow');
  });

  it('allows complete_goldfish and the capability read, and no other ladder call', () => {
    expect(verdict('mcp__repo-tools__ladder_action', { action: 'complete_goldfish', phaseId: 'PX-1' })).toBe('allow');
    expect(verdict('mcp__repo-tools__ladder_query', { query: 'model_capabilities' })).toBe('allow');
    for (const action of ['dispatch_worker', 'update_model_capabilities', 'resolve_goldfish', 'restore_locks']) expect(verdict('mcp__repo-tools__ladder_action', { action, phaseId: 'PX-1' }), action).toBe('deny');
    expect(verdict('mcp_repo-tools_ladder_query', { query: 'get_phase', phaseId: 'PX-2' })).toBe('deny');
  });

  it('normalizes both hook payloads', () => {
    expect(hookCall({ tool_name: 'Read', tool_input: { file_path: 'a' }, session_id: 's1' })).toEqual({ host: 'claude', toolCall: { name: 'Read', args: { file_path: 'a' } }, conversationId: 's1', agentId: null, agentType: null });
    expect(hookCall({ tool_name: 'Read', tool_input: {}, session_id: 's1', agent_id: 'a1', agent_type: 'goldfish-g2' })).toMatchObject({ conversationId: 's1', agentId: 'a1', agentType: 'goldfish-g2' });
    expect(hookCall({ conversationId: 'c1', toolCall: { name: 'read_file' } })).toEqual({ host: 'antigravity', toolCall: { name: 'read_file' }, conversationId: 'c1' });
  });
});

describe('goldfishDecision for a multi-agent Claude Goldfish', () => {
  const lock = { phaseId: 'PX-1', sessionId: 's1', stages: ['G1', 'G2', 'G5'] };
  const as = (agentType: string | null) => (name: string, args: Record<string, unknown>) => goldfishDecision({ name, args }, lock, REPO_ROOT, 's1', agentType);
  const coordinator = as(null);
  const g2 = as('goldfish-g2');
  const spawn = (extra: Record<string, unknown> = {}) => ({ description: 'G1', prompt: 'Run your stage for phase PX-1. Never open docs/IMPLEMENTATION-LADDER.md', subagent_type: 'goldfish-g1', ...extra });

  it('lets the coordinator start only the locked stages, with no model, isolation, resume or mode, and no stage start a subagent', () => {
    expect(coordinator('Agent', spawn()).decision).toBe('allow');
    expect(coordinator('Agent', spawn({ name: 'g1', run_in_background: true })).decision).toBe('allow');
    expect(coordinator('Agent', spawn({ subagent_type: 'goldfish-g5', run_in_background: false })).decision).toBe('allow');
    for (const extra of [{ model: 'sonnet' }, { isolation: 'worktree' }, { resume: 'a1' }, { mode: 'plan' }]) expect(coordinator('Agent', spawn(extra)), JSON.stringify(extra)).toMatchObject({ decision: 'deny', rule: 'agent-spawn' });
    for (const subagent_type of ['goldfish-g3', 'general-purpose', 'Explore', undefined]) expect(coordinator('Agent', spawn({ subagent_type })).decision, String(subagent_type)).toBe('deny');
    expect(g2('Agent', spawn())).toMatchObject({ decision: 'deny', rule: 'agent-spawn' });
    expect(goldfishDecision({ name: 'Agent', args: spawn({ subagent_type: 'goldfish-g3' }) }, { phaseId: 'PX-1', sessionId: 's1' }, REPO_ROOT, 's1', null).decision).toBe('allow');
  });

  it('keeps each stage to its own file: it writes only that, and opens no other stage file, the joined report or the log', () => {
    expect(g2('Write', { file_path: '.agent/tmp/phase-PX-1-goldfish-G2.md', content: 'x' }).decision).toBe('allow');
    expect(g2('Read', { file_path: join(REPO_ROOT, '.agent/tmp/phase-PX-1-goldfish-G2.md') }).decision).toBe('allow');
    expect(g2('Write', { file_path: '.agent/tmp/phase-PX-1-goldfish-G1.md', content: 'x' }).decision).toBe('deny');
    expect(g2('Read', { file_path: '.agent/tmp/phase-PX-1-goldfish-G1.md' })).toMatchObject({ decision: 'deny', rule: 'stage-scope' });
    expect(g2('Read', { file_path: '.agent/tmp/phase-PX-1-goldfish.md' })).toMatchObject({ decision: 'deny', rule: 'stage-scope' });
    expect(g2('Read', { file_path: 'docs/logs/GOLDFISH-LOG.md' })).toMatchObject({ decision: 'deny', rule: 'stage-scope' });
    expect(g2('Write', { file_path: 'docs/logs/GOLDFISH-LOG.md', content: 'x' }).decision).toBe('deny');
    expect(g2('Read', { file_path: '.agent/tmp/phase-PX-1-goldfish-prompt.md' }).decision).toBe('allow');
    expect(g2('Grep', { pattern: 'x', path: '.agent/tmp/phase-PX-1-goldfish-G2.md' }).decision).toBe('allow');
    expect(g2('Grep', { pattern: 'x', path: '.agent/tmp/phase-PX-1-slice.md' }).decision).toBe('allow');
    expect(g2('Grep', { pattern: 'x', path: '.agent/tmp/phase-PX-1-goldfish-prompt.md' }).decision).toBe('allow');
    expect(g2('Grep', { pattern: 'x', path: '.agent/tmp/phase-PX-1-goldfish-G1.md' })).toMatchObject({ decision: 'deny', rule: 'stage-scope' });
    expect(g2('Grep', { pattern: 'x', path: '.agent/tmp/phase-PX-1-goldfish.md' })).toMatchObject({ decision: 'deny', rule: 'stage-scope' });
    expect(g2('Grep', { pattern: 'x', path: '.agent/tmp' })).toMatchObject({ decision: 'deny', rule: 'search-root' });
    expect(g2('Glob', { pattern: '.agent/tmp/phase-PX-1-goldfish-G2.md' })).toMatchObject({ decision: 'deny', rule: 'search-root' });
    expect(g2('LS', { path: '.agent/tmp' })).toMatchObject({ decision: 'deny', rule: 'search-root' });
    expect(g2('Read', { file_path: 'src/ui/app.ts' }).decision).toBe('allow');
    expect(g2('Grep', { pattern: 'x', path: 'src' }).decision).toBe('allow');
    expect(g2('Grep', { pattern: 'lp-zsym', path: 'docs/CURRICULUM-GEOMETRIES.md' }).decision).toBe('allow');
    expect(g2('Read', { file_path: '/home/u/.claude/projects/ec/s1/tool-results/toolu_01abc.txt' }).decision).toBe('allow');
    expect(coordinator('Read', { file_path: '/home/u/.claude/projects/ec/s1/tool-results/toolu_01abc.txt' }).decision).toBe('allow');
    expect(g2('Read', { file_path: '/home/u/.claude/projects/ec/s2/tool-results/toolu_01abc.txt' }).decision).toBe('deny');
    expect(g2('Read', { file_path: '/home/u/.claude/projects/ec/s1/tool-results/../s1.jsonl' }).decision).toBe('deny');
    expect(g2('Read', { file_path: '/home/u/.claude/projects/ec/s1/s1.jsonl' }).decision).toBe('deny');
    expect(g2('Write', { file_path: '/home/u/.claude/projects/ec/s1/tool-results/toolu_01abc.txt', content: 'x' }).decision).toBe('deny');
    expect(g2('Bash', { command: 'cat /home/u/.claude/projects/ec/s1/tool-results/toolu_01abc.txt' }).decision).toBe('deny');
    expect(g2('Read', { file_path: 'docs/IMPLEMENTATION-LADDER.md' }).decision).toBe('deny');
    expect(as('general-purpose')('Read', { file_path: 'src/ui/app.ts' })).toMatchObject({ decision: 'deny', rule: 'stage-scope' });
  });

  it('keeps the coordinator thin: it writes only the log, reads only its inputs, and searches only COORDINATOR_READS via Grep', () => {
    expect(coordinator('Edit', { file_path: 'docs/logs/GOLDFISH-LOG.md', old_string: 'a', new_string: 'b' }).decision).toBe('allow');
    expect(coordinator('Write', { file_path: '.agent/tmp/phase-PX-1-goldfish-G1.md', content: 'x' }).decision).toBe('deny');
    expect(coordinator('Read', { file_path: '.agent/tmp/phase-PX-1-goldfish-G1.md' })).toMatchObject({ decision: 'deny', rule: 'stage-scope' });
    for (const file_path of ['docs/logs/README.md', 'docs/logs/GOLDFISH-LOG.md', 'AGENTS.md', '.agent/tmp/phase-PX-1-goldfish-prompt.md', join(REPO_ROOT, '.agent/tmp/phase-PX-1-slice.md')]) expect(coordinator('Read', { file_path }).decision, file_path).toBe('allow');
    for (const path of ['docs/logs/GOLDFISH-LOG.md', 'docs/logs/README.md', 'AGENTS.md', '.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md']) {
      expect(coordinator('Grep', { pattern: 'x', path }).decision, `coordinator Grep ${path}`).toBe('allow');
    }
    expect(coordinator('Grep', { pattern: 'x', path: 'docs/logs' })).toMatchObject({ decision: 'deny', rule: 'coordinator-scope' });
    expect(coordinator('Grep', { pattern: 'x', path: 'docs/logs/' })).toMatchObject({ decision: 'deny', rule: 'coordinator-scope' });
    expect(coordinator('Read', { file_path: 'src/ui/app.ts' })).toMatchObject({ decision: 'deny', rule: 'coordinator-scope' });
    expect(coordinator('Grep', { pattern: 'x', path: 'src' })).toMatchObject({ decision: 'deny', rule: 'coordinator-scope' });
    expect(coordinator('Grep', { pattern: 'x' })).toMatchObject({ decision: 'deny', rule: 'coordinator-scope' });
    expect(coordinator('Glob', { pattern: 'src/**' })).toMatchObject({ decision: 'deny', rule: 'coordinator-scope' });
    expect(coordinator('Glob', { pattern: 'AGENTS.md' })).toMatchObject({ decision: 'deny', rule: 'coordinator-scope' });
    expect(coordinator('LS', { path: 'docs/logs' })).toMatchObject({ decision: 'deny', rule: 'coordinator-scope' });
  });
});

describe('Claude Goldfish link and usage helpers', () => {
  it('extracts the claude.ai/code link from a pane with ANSI escapes, and returns null without one', () => {
    expect(extractRemoteUrl('\x1b[2m  /remote-control is active · Continue at \x1b[4mhttps://claude.ai/code/session_01LW\x1b[0m.\n')).toBe('https://claude.ai/code/session_01LW');
    expect(extractRemoteUrl('(https://claude.ai/code/session_x)')).toBe('https://claude.ai/code/session_x');
    expect(extractRemoteUrl('https://claude.ai/settings')).toBeNull();
    expect(extractRemoteUrl(null)).toBeNull();
  });

  it('counts each API message once, whatever its content blocks repeat', () => {
    const line = (id: string, output: number) => JSON.stringify({ type: 'assistant', message: { id, usage: { input_tokens: 1, output_tokens: output } } });
    expect(transcriptUsage([line('a', 2), line('a', 2), line('b', 3), ''].join('\n'))).toEqual({ input: 2, cacheCreate: 0, cacheRead: 0, output: 5, messages: 2 });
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

  it('passes the conversation id through, so a real hook allows that session its own spill', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-1' }));
    expect(hook(r, { name: 'read_file', args: { Path: '/h/.gemini/antigravity/brain/c1/.system_generated/steps/3/output.txt' } }).decision).toBe('allow');
    expect(hook(r, { name: 'read_file', args: { Path: '/h/.gemini/antigravity/brain/c2/.system_generated/steps/3/output.txt' } }).decision).toBe('deny');
  });

  it('denies when the lock is unreadable', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', '{not json');
    expect(hook(r, { name: 'read_file', args: { Path: 'AGENTS.md' } }).decision).toBe('deny');
    expect(hook(r, { name: 'mcp_repo-tools_ladder_action', args: { action: 'restore_locks' } }).decision).toBe('allow');
  });

  const claudeHook = (r: TmpRepo, input: object, cwd = r.root) => {
    const res = spawnSync(process.execPath, [join(r.root, 'scripts/goldfish-guard.mjs')], { cwd, env: childEnv(), encoding: 'utf8', input: JSON.stringify(input) });
    return JSON.parse(res.stdout) as { hookSpecificOutput?: { permissionDecision: string; permissionDecisionReason: string }; decision?: string };
  };
  const ladderRead = { tool_name: 'Read', tool_input: { file_path: 'docs/IMPLEMENTATION-LADDER.md' }, session_id: 's1' };

  it('denies in the format Claude Code obeys, for the locked session only, and audits only that session', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-1', sessionId: 's1' }));
    expect(claudeHook(r, ladderRead).hookSpecificOutput).toMatchObject({ permissionDecision: 'deny', permissionDecisionReason: expect.stringMatching(/Goldfish lock on PX-1/) });
    expect(claudeHook(r, { ...ladderRead, session_id: 'elephant' })).toEqual({});
    expect(hook(r, forbidden)).toEqual({ decision: 'allow' });
    const lines = readFileSync(join(r.root, '.agent/tmp/phase-PX-1-goldfish-audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { conversationId: string; tool: string });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ conversationId: 's1', tool: 'Read' });
  });

  it('leaves Claude sessions alone during an Antigravity review', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-1' }));
    expect(claudeHook(r, ladderRead)).toEqual({});
    expect(existsSync(join(r.root, '.agent/tmp/phase-PX-1-goldfish-audit.jsonl'))).toBe(false);
  });

  it('stops enforcing once the lock expires, and denies a lock whose expiry is not a date', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-1', sessionId: 's1', expiresAt: new Date(Date.now() - 1000).toISOString() }));
    expect(claudeHook(r, ladderRead)).toEqual({});
    expect(hook(r, forbidden).decision).toBe('allow');
    r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-1', sessionId: 's1', expiresAt: 'soon' }));
    expect(claudeHook(r, ladderRead).hookSpecificOutput?.permissionDecision).toBe('deny');
  });

  it('finds the repository from its own location, whatever directory runs it', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-1', sessionId: 's1' }));
    expect(claudeHook(r, ladderRead, tmpdir()).hookSpecificOutput?.permissionDecision).toBe('deny');
  });

  it('fails closed on an internal error while locked, open without a lock, and always exits 0', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-1', sessionId: 's1' }));
    mkdirSync(join(r.root, '.agent/tmp/phase-PX-1-goldfish-audit.jsonl'));
    const res = spawnSync(process.execPath, [join(r.root, 'scripts/goldfish-guard.mjs')], { cwd: r.root, env: childEnv(), encoding: 'utf8', input: JSON.stringify({ ...ladderRead, tool_input: { file_path: 'AGENTS.md' } }) });
    expect(res.status).toBe(0);
    expect(JSON.parse(res.stdout)).toMatchObject({ decision: 'deny', hookSpecificOutput: { permissionDecision: 'deny', permissionDecisionReason: 'Goldfish guard internal error.' } });
  });

  it('is wired into Claude Code with a quoted path, because the repository path holds a space, and exposes a timeout-free statusLine hook', () => {
    const settings = JSON.parse(readFileSync(join(REPO_ROOT, '.claude/settings.json'), 'utf8')) as {
      hooks: {
        PreToolUse: { matcher: string; hooks: { command: string }[] }[];
        Stop: { matcher: string; hooks: { command: string }[] }[];
      };
      statusLine?: { type: string; command: string; timeout?: number };
    };
    const [entry] = settings.hooks.PreToolUse;
    expect(entry.matcher).toBe('*');
    expect(entry.hooks[0].command).toBe('node "$CLAUDE_PROJECT_DIR/scripts/goldfish-guard.mjs"');
    const [stopEntry] = settings.hooks.Stop;
    expect(stopEntry.matcher).toBe('*');
    expect(stopEntry.hooks[0].command).toBe('node "$CLAUDE_PROJECT_DIR/scripts/goldfish-guard.mjs"');
    expect(settings.statusLine).toEqual({
      type: 'command',
      command: 'node "$CLAUDE_PROJECT_DIR/scripts/claude-statusline-quota.mjs"',
    });
    expect('timeout' in settings.statusLine!).toBe(false);
  });

  it('writes phase-<ID>-goldfish-done.json on a Claude Stop event for the locked sessionId without auditing or stdout', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-1', sessionId: 's1' }));
    const otherRes = spawnSync(process.execPath, [join(r.root, 'scripts/goldfish-guard.mjs')], {
      cwd: r.root,
      env: childEnv(),
      encoding: 'utf8',
      input: JSON.stringify({ hook_event_name: 'Stop', session_id: 'other-session' }),
    });
    expect(otherRes.status).toBe(0);
    expect(otherRes.stdout).toBe('');
    expect(existsSync(join(r.root, '.agent/tmp/phase-PX-1-goldfish-done.json'))).toBe(false);
    expect(existsSync(join(r.root, '.agent/tmp/phase-PX-1-goldfish-audit.jsonl'))).toBe(false);

    const stopRes = spawnSync(process.execPath, [join(r.root, 'scripts/goldfish-guard.mjs')], {
      cwd: r.root,
      env: childEnv(),
      encoding: 'utf8',
      input: JSON.stringify({ hook_event_name: 'Stop', session_id: 's1' }),
    });
    expect(stopRes.status).toBe(0);
    expect(stopRes.stdout).toBe('');
    expect(existsSync(join(r.root, '.agent/tmp/phase-PX-1-goldfish-audit.jsonl'))).toBe(false);
    expect(JSON.parse(readFileSync(join(r.root, '.agent/tmp/phase-PX-1-goldfish-done.json'), 'utf8'))).toMatchObject({
      phaseId: 'PX-1',
      sessionId: 's1',
    });
  });

  it('writes no done marker while a stage subagent is still running, and writes it once none is', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-1', sessionId: 's1' }));
    const done = join(r.root, '.agent/tmp/phase-PX-1-goldfish-done.json');
    const stop = (background_tasks: unknown) => spawnSync(process.execPath, [join(r.root, 'scripts/goldfish-guard.mjs')], { cwd: r.root, env: childEnv(), encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'Stop', session_id: 's1', background_tasks }) });
    expect(stop([{ id: 'a1', type: 'subagent', status: 'running', agent_type: 'goldfish-g2' }]).stdout).toBe('');
    expect(existsSync(done)).toBe(false);
    stop([{ id: 'a1', type: 'subagent', status: 'completed' }]);
    expect(existsSync(done)).toBe(true);
  });

  it('audits a stage call with its agent type, and denies unaudited a Goldfish whose token names an earlier lock', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-1', sessionId: 's1' }));
    expect(claudeHook(r, { tool_name: 'Read', tool_input: { file_path: 'src/a.ts' }, session_id: 's1', agent_id: 'a1', agent_type: 'goldfish-g1' })).toEqual({});
    const audit = join(r.root, '.agent/tmp/phase-PX-1-goldfish-audit.jsonl');
    expect(JSON.parse(readFileSync(audit, 'utf8').trim())).toMatchObject({ agentId: 'a1', agentType: 'goldfish-g1', tool: 'Read', decision: 'allow' });
    const stale = spawnSync(process.execPath, [join(r.root, 'scripts/goldfish-guard.mjs')], { cwd: r.root, env: childEnv({ EC_GOLDFISH_LOCK_ID: 'old-session' }), encoding: 'utf8', input: JSON.stringify({ tool_name: 'Read', tool_input: { file_path: 'src/a.ts' }, session_id: 'old-session' }) });
    expect(JSON.parse(stale.stdout).hookSpecificOutput).toMatchObject({ permissionDecision: 'deny' });
    expect(readFileSync(audit, 'utf8').trim().split('\n')).toHaveLength(1);
    const same = spawnSync(process.execPath, [join(r.root, 'scripts/goldfish-guard.mjs')], { cwd: r.root, env: childEnv({ EC_GOLDFISH_LOCK_ID: 's1' }), encoding: 'utf8', input: JSON.stringify({ tool_name: 'Read', tool_input: { file_path: 'src/a.ts' }, session_id: 's1', agent_type: 'goldfish-g1' }) });
    expect(JSON.parse(same.stdout)).toEqual({});
  });
});

describe('zero-429 claude_pro live quota sync', () => {
  const temps: string[] = [];
  afterEach(() => {
    while (temps.length > 0) rmSync(temps.pop()!, { recursive: true, force: true });
  });

  const makeTempDir = () => {
    const d = mkdtempSync(join(tmpdir(), 'ec-claude-quota-'));
    temps.push(d);
    return d;
  };

  it('passes auditHeaderSource for scripts/claude-statusline-quota.mjs', () => {
    const src = readFileSync(join(REPO_ROOT, 'scripts/claude-statusline-quota.mjs'), 'utf8');
    expect(auditHeaderSource('scripts/claude-statusline-quota.mjs', src)).toEqual([]);
  });

  it('parses Anthropic unified ratelimit headers and applies windows while preserving sticky operator marks until resetsAt passes', () => {
    const headers = new Headers({
      'anthropic-ratelimit-unified-5h-utilization': '0.25',
      'anthropic-ratelimit-unified-5h-reset': '1800000000',
      'anthropic-ratelimit-unified-5h-status': 'allowed',
      'anthropic-ratelimit-unified-7d-utilization': '0.57',
      'anthropic-ratelimit-unified-7d-reset': '1800500000',
      'anthropic-ratelimit-unified-7d-status': 'rejected',
    });
    const parsed = quotaFromClaudeHeaders(headers);
    expect(parsed).toEqual({
      window5h: { remainingPct: 75, resetsAt: new Date(1800000000 * 1000).toISOString(), status: 'allowed' },
      weekly: { remainingPct: 43, resetsAt: new Date(1800500000 * 1000).toISOString(), status: 'rejected' },
    });

    const now = Date.parse('2026-11-16T12:00:00.000Z');
    const stickyLow = { remainingPct: 20, state: 'low', lowThresholdPct: 25, resetsAt: '2026-11-16T14:00:00.000Z' };
    const kept = applyClaudeQuotaWindow(stickyLow, { remainingPct: 90, resetsAt: '2026-11-16T15:00:00.000Z', status: 'allowed' }, now);
    expect(kept).toMatchObject({ remainingPct: 90, state: 'low', resetsAt: '2026-11-16T15:00:00.000Z', lastSyncedAt: '2026-11-16T12:00:00.000Z' });

    const expired = { remainingPct: 0, state: 'exhausted', lowThresholdPct: 25, resetsAt: '2026-11-16T11:00:00.000Z' };
    const cleared = applyClaudeQuotaWindow(expired, { remainingPct: 88, resetsAt: '2026-11-16T17:00:00.000Z', status: 'allowed' }, now);
    expect(cleared).toMatchObject({ remainingPct: 88, state: 'normal', resetsAt: '2026-11-16T17:00:00.000Z' });
  });

  it('statusLine hook syncs rate_limits atomically, preserves sticky marks, and exits 0 with empty stdout on malformed/missing input', () => {
    const root = makeTempDir();
    const regFile = join(root, '.agent/tmp/model-registry.json');
    expect(runStatusline('', { root })).toBe(0);
    expect(runStatusline('{bad json', { root })).toBe(0);
    expect(runStatusline(JSON.stringify({ model: 'x' }), { root })).toBe(0);
    expect(existsSync(regFile)).toBe(false);

    const now = Date.parse('2026-11-16T12:00:00.000Z');
    const existing = defaultRegistry();
    existing.quotaPools.claude_pro.weekly = {
      remainingPct: 15,
      state: 'low',
      lowThresholdPct: 20,
      resetsAt: '2026-11-20T00:00:00.000Z',
    };
    existing.quotaPools.antigravity_ultra.heliumWindow5h = {
      remainingPct: 77,
      state: 'normal',
      lowThresholdPct: 15,
      resetsAt: '2026-11-20T01:00:00.000Z',
    };
    existing.quotaPools.antigravity_ultra.hydrogenWindow5h = {
      remainingPct: 12,
      state: 'low',
      lowThresholdPct: 15,
      resetsAt: '2026-11-20T01:00:00.000Z',
    };
    mkdirSync(join(root, '.agent/tmp'), { recursive: true });
    writeFileSync(regFile, JSON.stringify(existing));

    const payload = {
      rate_limits: {
        five_hour: { used_percentage: 12.5, resets_at: 1800000000 },
        seven_day: { used_percentage: 35, resets_at: 1800500000 },
      },
    };
    expect(parseStatuslineRateLimits(payload)).toEqual({
      window5h: { remainingPct: 87.5, resetsAt: new Date(1800000000 * 1000).toISOString(), status: null },
      weekly: { remainingPct: 65, resetsAt: new Date(1800500000 * 1000).toISOString(), status: null },
    });
    const res = syncStatuslineQuota(payload, { root, now });
    expect(res.updated).toBe(true);
    const saved = JSON.parse(readFileSync(regFile, 'utf8'));
    expect(saved.quotaPools.claude_pro.window5h).toMatchObject({ remainingPct: 87.5, state: 'normal', resetsAt: new Date(1800000000 * 1000).toISOString() });
    expect(saved.quotaPools.claude_pro.weekly).toMatchObject({ remainingPct: 65, state: 'low', resetsAt: new Date(1800500000 * 1000).toISOString() });
    expect(saved.quotaPools.claude_pro.lastSyncedAt).toBe('2026-11-16T12:00:00.000Z');
    expect(saved.quotaPools.antigravity_ultra.heliumWindow5h).toMatchObject({ remainingPct: 77, state: 'normal', resetsAt: '2026-11-20T01:00:00.000Z' });
    expect(saved.quotaPools.antigravity_ultra.hydrogenWindow5h).toBeUndefined();

    // Real subprocess invocation via CLI with empty stdout on malformed stdin.
    const cliRoot = makeTempDir();
    const badProc = spawnSync(process.execPath, [join(REPO_ROOT, 'scripts/claude-statusline-quota.mjs')], {
      cwd: cliRoot,
      input: 'not-json',
      encoding: 'utf8',
    });
    expect(badProc.status).toBe(0);
    expect(badProc.stdout).toBe('');
  });

  it('syncLiveQuota runs cold-start Haiku probe only when stale (>15m, missing, or pre-dispatch), never mutates credentials, and skips cleanly on auth/network errors', async () => {
    const setupOffline = (opts: { fetchImpl?: typeof fetch; env?: Record<string, string | undefined>; creds?: object } = {}) => {
      const r = makeTmpRepo({ scripts: ['scripts/goldfish-guard.mjs'], files: { 'docs/logs/GOLDFISH-LOG.md': '# Log\n' } });
      const h = makeTempDir();
      if (opts.creds) {
        mkdirSync(join(h, '.claude'), { recursive: true });
        writeFileSync(join(h, '.claude/.credentials.json'), JSON.stringify(opts.creds));
      }
      const tools = createRepoTools({
        root: r.root,
        home: h,
        env: opts.env ?? {},
        fetchImpl: opts.fetchImpl ?? (async () => {
          throw new Error('offline');
        }),
        runLadder: () => ({ ok: true, status: 0, output: 'ok' }),
      });
      return { r, h, tools };
    };

    // 1. Missing lastSyncedAt + valid OAuth triggers exactly 1 Haiku probe, persists lastSyncedAt, and caches for 15m.
    const calls: { url: string; init?: RequestInit }[] = [];
    const oauthSecret = 'oauth-secret-xyz';
    const credsPayload = { claudeAiOauth: { accessToken: oauthSecret, expiresAt: Date.now() + 300_000 } };
    const env1 = setupOffline({
      creds: credsPayload,
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), init });
        return new Response('{}', {
          status: 200,
          headers: {
            'anthropic-ratelimit-unified-5h-utilization': '0.15',
            'anthropic-ratelimit-unified-5h-reset': '1800000000',
            'anthropic-ratelimit-unified-5h-status': 'allowed',
            'anthropic-ratelimit-unified-7d-utilization': '0.40',
            'anthropic-ratelimit-unified-7d-reset': '1800500000',
            'anthropic-ratelimit-unified-7d-status': 'allowed',
          },
        });
      },
    });
    const credsPath = join(env1.h, '.claude/.credentials.json');
    const credsBefore = readFileSync(credsPath, 'utf8');

    const q1 = await env1.tools.ladderQuery({ query: 'model_capabilities' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.anthropic.com/v1/messages');
    expect(JSON.parse(String(calls[0].init?.body))).toMatchObject({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1,
      messages: [{ role: 'user', content: '.' }],
    });
    expect(q1.registry.quotaPools.claude_pro.window5h.remainingPct).toBe(85);
    expect(q1.registry.quotaPools.claude_pro.weekly.remainingPct).toBe(60);
    expect(q1.registry.quotaPools.claude_pro.lastSyncedAt).toBeTruthy();
    expect(q1.quotaNote).toContain('claude_pro');
    expect(q1.quotaNote).toContain('antigravity_ultra.weekly');
    expect(readFileSync(credsPath, 'utf8')).toBe(credsBefore);
    expect(JSON.stringify(q1)).not.toContain(oauthSecret);

    // Second query within 15m hits cache (zero additional HTTP requests).
    await env1.tools.ladderQuery({ query: 'model_capabilities' });
    expect(calls).toHaveLength(1);

    // 1b. lastSyncedAt > 15m old triggers a fresh probe.
    const agedReg = JSON.parse(readFileSync(join(env1.r.root, '.agent/tmp/model-registry.json'), 'utf8'));
    agedReg.quotaPools.claude_pro.lastSyncedAt = new Date(Date.now() - 16 * 60_000).toISOString();
    writeFileSync(join(env1.r.root, '.agent/tmp/model-registry.json'), JSON.stringify(agedReg));
    await env1.tools.ladderQuery({ query: 'model_capabilities' });
    expect(calls).toHaveLength(2);

    // 2. Older than latest Claude dispatch (via agy-usage-ledger or registry.dispatches) triggers a fresh probe even within 15m.
    const regOnDisk = JSON.parse(readFileSync(join(env1.r.root, '.agent/tmp/model-registry.json'), 'utf8'));
    regOnDisk.quotaPools.claude_pro.lastSyncedAt = new Date(Date.now() - 120_000).toISOString();
    writeFileSync(join(env1.r.root, '.agent/tmp/model-registry.json'), JSON.stringify(regOnDisk));
    writeFileSync(
      join(env1.r.root, '.agent/tmp/agy-usage-ledger.json'),
      JSON.stringify({ kind: 'dispatches', entries: [{ ts: new Date(Date.now() - 30_000).toISOString(), mode: 'claude', role: 'goldfish' }] }),
    );
    await env1.tools.ladderQuery({ query: 'model_capabilities' });
    expect(calls).toHaveLength(3);

    // 2b. Claude dispatch recorded only in registry.dispatches also triggers a fresh probe.
    const regWithDispatch = JSON.parse(readFileSync(join(env1.r.root, '.agent/tmp/model-registry.json'), 'utf8'));
    regWithDispatch.quotaPools.claude_pro.lastSyncedAt = new Date(Date.now() - 60_000).toISOString();
    regWithDispatch.dispatches['PX-9:goldfish:STAGE_2_DISPATCH_GOLDFISH:0'] = {
      modelId: 'claude-opus-5-6',
      role: 'goldfish',
      ts: new Date(Date.now() - 10_000).toISOString(),
    };
    writeFileSync(join(env1.r.root, '.agent/tmp/model-registry.json'), JSON.stringify(regWithDispatch));
    writeFileSync(join(env1.r.root, '.agent/tmp/agy-usage-ledger.json'), JSON.stringify({ kind: 'dispatches', entries: [] }));
    await env1.tools.ladderQuery({ query: 'model_capabilities' });
    expect(calls).toHaveLength(4);

    // 2c. Historical retired claude-* dispatch entries still trigger a fresh probe.
    regWithDispatch.quotaPools.claude_pro.lastSyncedAt = new Date(Date.now() - 60_000).toISOString();
    regWithDispatch.dispatches = {
      'PX-8:goldfish:STAGE_2_DISPATCH_GOLDFISH:0': {
        modelId: 'claude-legacy-model',
        role: 'goldfish',
        ts: new Date(Date.now() - 5_000).toISOString(),
      },
    };
    writeFileSync(join(env1.r.root, '.agent/tmp/model-registry.json'), JSON.stringify(regWithDispatch));
    await env1.tools.ladderQuery({ query: 'model_capabilities' });
    expect(calls).toHaveLength(5);

    // 3. Expired OAuth (<= now + 60_000) without ANTHROPIC_API_KEY skips without calling fetchImpl or mutating credentials.
    let skippedCalls = 0;
    const envExpired = setupOffline({
      creds: { claudeAiOauth: { accessToken: 'expired-tok', expiresAt: Date.now() + 30_000 } },
      fetchImpl: async () => {
        skippedCalls += 1;
        return new Response('{}', { status: 200 });
      },
    });
    const expiredBefore = readFileSync(join(envExpired.h, '.claude/.credentials.json'), 'utf8');
    const qExpired = await envExpired.tools.ladderQuery({ query: 'model_capabilities' });
    expect(skippedCalls).toBe(0);
    expect(qExpired.registry.quotaPools.claude_pro.lastSyncedAt).toBeUndefined();
    expect(readFileSync(join(envExpired.h, '.claude/.credentials.json'), 'utf8')).toBe(expiredBefore);

    // 4. 401 and network errors skip cleanly without throwing or marking windows, using ANTHROPIC_API_KEY fallback.
    const apiKeyCalls: Record<string, string>[] = [];
    const env401 = setupOffline({
      creds: { claudeAiOauth: { accessToken: 'expired-tok', expiresAt: Date.now() - 10_000 } },
      env: { ANTHROPIC_API_KEY: 'sk-ant-test-key' },
      fetchImpl: async (_url, init) => {
        apiKeyCalls.push(init?.headers as Record<string, string>);
        return new Response('unauthorized', {
          status: 401,
          headers: { 'anthropic-ratelimit-unified-5h-utilization': '0.99' },
        });
      },
    });
    const q401 = await env401.tools.ladderQuery({ query: 'model_capabilities' });
    expect(apiKeyCalls).toHaveLength(1);
    expect(apiKeyCalls[0]['x-api-key']).toBe('sk-ant-test-key');
    expect(q401.registry.quotaPools.claude_pro.window5h.remainingPct).toBe(100);
    expect(q401.registry.quotaPools.claude_pro.lastSyncedAt).toBeUndefined();

    const envNetErr = setupOffline({
      env: { ANTHROPIC_API_KEY: 'sk-ant-secret-err' },
      fetchImpl: async () => {
        throw new Error('connect failed with sk-ant-secret-err');
      },
    });
    const qNet = await envNetErr.tools.ladderQuery({ query: 'model_capabilities' });
    expect(qNet.registry.quotaPools.claude_pro.lastSyncedAt).toBeUndefined();
    expect(JSON.stringify(qNet)).not.toContain('sk-ant-secret-err');

    // Clean up disposable tmp repos
    env1.r.cleanup();
    envExpired.r.cleanup();
    env401.r.cleanup();
    envNetErr.r.cleanup();
  });
});

describe('TOOLS-3 Workstreams B & D1 harness hardening', () => {
  const cleanups: TmpRepo[] = [];
  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.cleanup();
  });

  it('B2: demandFromText treats SCI-/SEC- as non-physics and resolveGoldfishStages decouples skip G3 from skip G4', () => {
    expect(demandFromText({ phaseId: 'SCI-1', role: 'goldfish', text: PHYSICS_SPEC }).profile).not.toBe('physics');
    expect(demandFromText({ phaseId: 'SEC-1', role: 'goldfish', text: PHYSICS_SPEC }).profile).not.toBe('physics');
    expect(resolveGoldfishStages('## Phase Focus\n\nG1, G2, G4, G5 (skip G3)\n\n## Goldfish Contract\nBody')).toEqual(['G1', 'G2', 'G4', 'G5']);
    expect(resolveGoldfishStages('## Phase Focus\n\nG1, G2, G5 (skip G3 and G4)\n\n## Goldfish Contract\nBody')).toEqual(['G1', 'G2', 'G5']);
    expect(resolveGoldfishStages('## Phase Focus\n\nskip G4\n\n## Goldfish Contract\nBody')).toEqual(['G1', 'G2', 'G3', 'G5']);
    expect(resolveGoldfishStages('skip G3')).toEqual(['G1', 'G2', 'G4', 'G5']);
    expect(resolveGoldfishStages('## Goldfish Contract\nG3 and G4 may be skipped.')).toEqual(['G1', 'G2', 'G3', 'G4', 'G5']);
  });

  it('D1: changedSnippetLines supports changed-target-lines-only quoting, undefined fallback, and pure insertions', () => {
    expect(changedSnippetLines('line1\nconst a = 1;\nline3', 'line1\nconst a = 2;\nline3')).toBe('const a = 1;');
    expect(changedSnippetLines('line1\nline3', 'line1\ninserted\nline3')).toBe('line1\nline3');
    expect(changedSnippetLines('const x = 1;', undefined)).toBe('const x = 1;');
  });

  it('B1/B6: goldfishDecision enforces coldSlice stage-scope, synced roots, .claude/worktrees & mutation-report denials, safe ! globs, and docs/audits/<ID>* Glob', () => {
    const lockCold = { phaseId: 'PX-1', sessionId: 's1', stages: ['G1', 'G2', 'G3', 'G4', 'G5'], coldSlice: true };
    const asStage = (agentType: string) => (name: string, args: Record<string, unknown>) =>
      goldfishDecision({ name, args }, lockCold, REPO_ROOT, 's1', agentType);
    const g1 = asStage('goldfish-g1');
    const g2 = asStage('goldfish-g2');
    const g5 = asStage('goldfish-g5');

    // Cold-slice enforcement
    expect(g2('Read', { file_path: '.agent/tmp/phase-PX-1-slice-cold.md' }).decision).toBe('allow');
    expect(g2('Grep', { pattern: 'x', path: '.agent/tmp/phase-PX-1-slice-cold.md' }).decision).toBe('allow');
    expect(g2('Read', { file_path: '.agent/tmp/phase-PX-1-slice.md' })).toMatchObject({ decision: 'deny', rule: 'stage-scope' });
    expect(g2('Grep', { pattern: 'x', path: '.agent/tmp/phase-PX-1-slice.md' })).toMatchObject({ decision: 'deny', rule: 'stage-scope' });
    expect(g1('Read', { file_path: '.agent/tmp/phase-PX-1-slice.md' }).decision).toBe('allow');
    expect(g5('Read', { file_path: '.agent/tmp/phase-PX-1-slice.md' }).decision).toBe('allow');

    // Synced search roots (B1)
    for (const p of ['lessons', 'docs/AGENT-COMMANDS.md', 'docs/UI-UX-SPEC.md', 'docs/ELEPHANT-LADDER-ARCHITECTURE.md', 'docs/architecture.md', 'README.md', '.gitignore', '.graphifyignore']) {
      expect(g2('Grep', { pattern: 'x', path: p }).decision, p).toBe('allow');
    }

    // Denials: .claude/worktrees, *-mutation-report.json, bare-root **/
    expect(g2('Read', { file_path: '.claude/worktrees/w1/src/a.ts' })).toMatchObject({ decision: 'deny', rule: 'forbidden-path' });
    expect(g2('Read', { file_path: 'docs/audits/PX-1-mutation-report.json' })).toMatchObject({ decision: 'deny', rule: 'forbidden-path' });
    expect(g2('Glob', { path: 'docs/audits', pattern: 'PX-1-mutation-report*' })).toMatchObject({ decision: 'deny', rule: 'forbidden-path' });
    expect(g2('Grep', { path: 'docs/audits', glob: '*-mutation-report.json', pattern: 'x' })).toMatchObject({ decision: 'deny', rule: 'forbidden-path' });
    expect(g2('Glob', { pattern: '**/*.ts' })).toMatchObject({ decision: 'deny', rule: 'search-root' });
    expect(g2('Glob', { path: '.', pattern: '**/*.ts' })).toMatchObject({ decision: 'deny', rule: 'search-root' });

    // docs/audits/<ID>* Glob
    expect(g2('Glob', { path: 'docs/audits', pattern: 'PX-1*' }).decision).toBe('allow');
    expect(g2('Glob', { pattern: 'docs/audits/PX-1-*' }).decision).toBe('allow');
    expect(g2('Glob', { path: 'docs/audits', pattern: '*-mutants.json' }).decision).toBe('allow');

    // Safe negated ! globs stripped before FORBIDDEN_STEMS while positive forbidden stays denied
    expect(g2('Glob', { pattern: '{src/**,!**/.claude/worktrees/**,!**/node_modules/**}' }).decision).toBe('allow');
    expect(g2('Glob', { pattern: '{.claude/worktrees/**,!**/node_modules/**}' })).toMatchObject({ decision: 'deny', rule: 'forbidden-path' });
    expect(g2('Grep', { path: 'src', glob: '!**/.claude/worktrees/**', pattern: 'x' }).decision).toBe('allow');
    expect(g2('Grep', { path: '.', glob: '!docs/**', pattern: 'x' })).toMatchObject({ decision: 'deny', rule: 'search-root' });
    expect(g2('Grep', { path: 'docs/audits', glob: '!*-mutation-report.json', pattern: 'x' })).toMatchObject({ decision: 'deny', rule: 'search-root' });
  });

  it('B3/B5/B6: resolveGoldfish validates Blocker/Major REJECT evidence, allows Nit prose, routes G2-G4 to cold slice, passes --setting-sources project,local, and flags G2 full-slice audit breach', async () => {
    const r = makeTmpRepo({
      scripts: ['scripts/goldfish-guard.mjs'],
      files: {
        'src/a.ts': 'export const a = 1;\nexport const b = 2;\n',
        'tests/counter.test.ts': 'export const ok = true;\n',
        '.gitignore': 'node_modules\n',
        'node_modules/@scope/pkg/index.js': 'module.exports = 1;\n',
        'docs/logs/GOLDFISH-LOG.md': '# Log\n',
        'docs/logs/WORKER-LOG.md': '# Log\n',
      },
    });
    cleanups.push(r);
    const spawned: string[] = [];
    const tools = createRepoTools({
      root: r.root,
      home: r.root,
      spawnDetached: (cmd) => { spawned.push(cmd); },
      runLadder: (args) => {
        if (args[0] === 'export-slice') {
          r.write(`.agent/tmp/phase-${ID}-slice.md`, '# Full slice\n');
          r.write(`.agent/tmp/phase-${ID}-slice-cold.md`, '# Cold slice\n');
          r.write(`.agent/tmp/phase-${ID}-goldfish-prompt.md`, '## Phase Focus\nG1, G2, G4, G5 (skip G3)\n## Goldfish Contract\nBody\n');
        }
        if (args[0] === 'done') return { ok: true, status: 0, output: '✓ Marked Phase PX-1 as DONE in docs/ladder/ (newly unblocked READY: PX-2, PX-3)\n' };
        return { ok: true, status: 0, output: 'ok' };
      },
    });

    // B4 done promotedPhases parsing
    await expect(tools.ladderAction({ action: 'done', phaseId: ID })).resolves.toMatchObject({ promotedPhases: ['PX-2', 'PX-3'] });

    // B5 --setting-sources project,local + B6 coldSlice lock + B2 decoupled stages
    const disp = await tools.ladderAction({ action: 'dispatch_goldfish', phaseId: ID, preferredHost: 'claude', approvedModel: 'claude-sonnet-5-6' });
    expect(disp.stages).toEqual(['G1', 'G2', 'G4', 'G5']);
    expect(disp.command).toContain("'--setting-sources' 'project,local'");
    expect(spawned[0]).toContain("'--setting-sources' 'project,local'");
    const lock = JSON.parse(readFileSync(join(r.root, '.agent/tmp/goldfish-lock.json'), 'utf8'));
    expect(lock.coldSlice).toBe(true);
    const agents = goldfishAgents({ id: ID, stages: ['G1', 'G2', 'G5'], root: r.root });
    expect(agents['goldfish-g1'].prompt).toContain(`phase-${ID}-slice.md`);
    expect(agents['goldfish-g2'].prompt).toContain(`phase-${ID}-slice-cold.md`);
    expect(agents['goldfish-g5'].prompt).toContain(`phase-${ID}-slice.md`);

    // B6 isBreach flags G2 full-slice allow entry under coldSlice
    r.write(`.agent/tmp/phase-${ID}-goldfish-G1.md`, '### G1-1 🟡 Major — m1\n- **Evidence:** `.gitignore:1` and `node_modules/@scope/pkg/index.js:1`\n### G1-2 🟢 Nit — n1\n\n0 🔴 Blocker | 1 🟡 Major | 1 🟢 Nit\n');
    r.write(`.agent/tmp/phase-${ID}-goldfish-G2.md`, '0 🔴 Blocker | 0 🟡 Major | 0 🟢 Nit\n');
    r.write(`.agent/tmp/phase-${ID}-goldfish-G4.md`, '0 🔴 Blocker | 0 🟡 Major | 0 🟢 Nit\n');
    r.write(`.agent/tmp/phase-${ID}-goldfish-G5.md`, '0 🔴 Blocker | 0 🟡 Major | 0 🟢 Nit\n');
    r.write('docs/logs/GOLDFISH-LOG.md', `# Log\n${ID}\n`);
    r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${JSON.stringify({ tool: 'Read', agentType: 'goldfish-g2', args: JSON.stringify({ file_path: `.agent/tmp/phase-${ID}-slice.md` }), decision: 'allow' })}\n`);
    r.write(`.agent/tmp/phase-${ID}-goldfish-done.json`, JSON.stringify({ phaseId: ID }));
    const comp = await tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
    expect(comp.breaches).toHaveLength(1);
    expect(comp.unverifiedCitations).toEqual([]);

    // B3 REJECT evidence validation
    await expect(tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision: 'REJECT', note: 'bare prose' }] })).rejects.toThrow(/verifiable on-disk/);
    await expect(tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision: 'REJECT', note: 'src/missing.ts:1 nope' }] })).rejects.toThrow(/verifiable on-disk/);
    await expect(tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision: 'REJECT', note: 'src/a.ts:99 out of range' }] })).rejects.toThrow(/verifiable on-disk/);
    await expect(tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision: 'REJECT', note: 'counter-test: src/a.ts not under tests' }] })).rejects.toThrow(/verifiable on-disk/);
    await expect(tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision: 'REJECT', note: 'counter-test: tests/missing.test.ts' }] })).rejects.toThrow(/verifiable on-disk/);
    await expect(tools.ladderAction({
      action: 'resolve_goldfish',
      phaseId: ID,
      resolutions: [
        { finding: 'G1-1', decision: 'REJECT', note: 'counter-test: tests/counter.test.ts proves invariant' },
        { finding: 'G1-2', decision: 'REJECT', note: 'nit prose only is fine' },
      ],
    })).resolves.toMatchObject({ requiresOperatorApproval: true });
    await expect(tools.ladderAction({
      action: 'resolve_goldfish',
      phaseId: ID,
      resolutions: [{ finding: 'G1-1', decision: 'REJECT', note: '.gitignore:1 covers this' }],
    })).resolves.toMatchObject({ requiresOperatorApproval: true });
  });

  it('B7/B4: verifyWorkerIntegrity enforces mutant spec, harness allowlist, tests internals, advisory logWarnings, and complete_worker promotedPhases', () => {
    const r = makeTmpRepo({
      files: {
        'docs/ladder/INDEX.md': [
          '# Ladder',
          '## Master Execution Matrix',
          '| Order | Phase | Status | Title | Up | Down | Model | Mode | Effort |',
          '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
          '| **1** | **`PHYS-9`** | `READY` | Physics | — | `PHYS-10` | M | `Normal` | `Low` |',
          '| **2** | **`PHYS-10`** | `BLOCKED` | Next | `PHYS-9` | — | M | `Normal` | `Low` |',
          '',
        ].join('\n'),
        'docs/ladder/phases/PHYS-9.md': '## Phase `PHYS-9`: Physics\n* **Status:** READY\n* **Functional Description:**\n  * Allowed to edit `scripts/ladder.ts`.\n* **Missing Information / TODOs:**\n  * Note mentions `scripts/goldfish-guard.mjs`.\n',
        'docs/audits/PHYS-9-mutants.json': '{"mutants":[]}\n',
        'scripts/ladder.ts': 'export const x = 1;\n',
        'scripts/goldfish-guard.mjs': 'export const g = 1;\n',
        'tests/sim/a.test.ts': 'export const ok = 1;\n',
      },
    });
    cleanups.push(r);
    const baseHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).stdout.trim();

    // Clean initially
    expect(verifyWorkerIntegrity(r.root, baseHead, 'PHYS-9')).toEqual({ integrityClean: true, integrityViolations: [], logWarnings: [] });

    // Spec-cited above TODOs allowed on non-TOOLS, below TODOs denied
    r.write('scripts/ladder.ts', 'export const x = 2;\n');
    expect(verifyWorkerIntegrity(r.root, baseHead, 'PHYS-9').integrityClean).toBe(true);
    r.write('scripts/goldfish-guard.mjs', 'export const g = 2;\n');
    expect(verifyWorkerIntegrity(r.root, baseHead, 'PHYS-9').integrityClean).toBe(false);
    // TOOLS-* allows harness edits (but still forbids *-mutants.json!)
    expect(verifyWorkerIntegrity(r.root, baseHead, 'TOOLS-3').integrityClean).toBe(true);
    r.write('docs/audits/PHYS-9-mutants.json', '{"mutants":[1]}\n');
    const mutRes = verifyWorkerIntegrity(r.root, baseHead, 'TOOLS-3');
    expect(mutRes.integrityClean).toBe(false);
    expect(mutRes.integrityViolations.join('\n')).toMatch(/mutant spec/i);

    // Forbidden test diff token outside tests/scripts/**
    r.write('tests/sim/a.test.ts', 'export const ok = process.env.EC_MUTANT_TARGET;\n');
    const testRes = verifyWorkerIntegrity(r.root, baseHead, 'TOOLS-3');
    expect(testRes.integrityViolations.join('\n')).toMatch(/EC_MUTANT_TARGET/);

    // Advisory logWarnings: flags raw cat/grep on docs/ladder/ while excluding ladder.ts, git diff, and policy lines
    const logFile = join(r.root, 'worker.log');
    writeFileSync(logFile, [
      'NEVER read, grep, search, or edit docs/ladder/ directly',
      'npx tsx scripts/ladder.ts status --no-clip docs/ladder/',
      'git --no-optional-locks diff docs/ladder/INDEX.md',
      'cat docs/ladder/phases/PHYS-9.md',
    ].join('\n'));
    const logRes = verifyWorkerIntegrity(r.root, baseHead, 'TOOLS-3', { logPath: logFile });
    expect(logRes.logWarnings).toEqual(['cat docs/ladder/phases/PHYS-9.md']);
  });
});
