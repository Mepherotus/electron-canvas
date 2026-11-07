/**
 * @module tests/scripts/repo-tools.test.ts — Regression tests for the `repo-tools` MCP logic and the Goldfish guard.
 * @scope Tests `selectModel`, `parseGoldfishReport`, `quotaFromUserStatus`, every dispatch and complete action, `resolve_goldfish`, `restore_locks`, `graph_semantic` and `goldfishDecision`, in disposable repositories with a stub `language_server` and a fake ladder.
 * @anti-scope Must never reach a real Hub or start a real conversation: `home` always points at a temp directory holding the stub.
 * @invariants
 * - THE tests SHALL fail if a `claude-*` model is accepted, if the Hub token appears in any tool result, or if a dispatch runs without its pre-conditions.
 * - THE tests SHALL fail if `complete_goldfish` passes with a missing audit, a violation, a breach, an unparsed finding, disagreeing counts or a mutant snippet the report does not quote.
 * - THE tests SHALL fail if `unverifiedCitations` misses a missing file, a line below 1 or past the end, or a misplaced quote, or flags a correct citation.
 * - THE tests SHALL fail if a multi-line snippet quoted in JSON-escaped form counts as missing, if a DEFER note misses its named phase, if a purge deletes a phase with a live lock, a running Worker or an open gate, or if `audit:export` does not follow a gate or a resolution.
 * - THE tests SHALL fail if the guard allows a forbidden path, another session's output or git history read while locked, or blocks anything while unlocked.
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
const REPORT = `# Report\n### G1-1 🟡 Major — a gap\nbody\n### G2-1 🟢 Nit — wording\n\nCounts: 0 🔴 Blocker | 1 🟡 Major | 1 🟢 Nit\n`;
const NIT_REPORT = '### G1-1 🟢 Nit — x\n\n0 🔴 Blocker | 0 🟡 Major | 1 🟢 Nit\n';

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

  const setup = (opts: { hub?: boolean; port?: number; mutationGate?: string; exporter?: boolean } = {}): Env => {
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
      expect(e.calls).toContainEqual(['note', ID, 'Goldfish resolved: FIX G1-1']);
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
      e.r.write('docs/IMPLEMENTATION-LADDER.md', `## Phase \`${ID}\`: A\n\n* **Status:** READY\n\n---\n\n## Phase \`PX-2\`: B\n\n* **Status:** BLOCKED\n\n---\n`);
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
      e.r.write('docs/IMPLEMENTATION-LADDER.md', `## Phase \`${ID}\`: A\n\n* **Status:** READY\n\n---\n`);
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

  describe('complete_worker cleanup', () => {
    const LADDER = (status: string): string => `## Phase \`${ID}\`: Title\n\n* **Status:** ${status}\n\n---\n\n## Phase \`PX-10\`: Other\n\n* **Status:** DONE\n\n---\n`;
    const passing = (ladder: string): Env => {
      const e = setup();
      e.r.write('docs/logs/WORKER-LOG.md', `${ID}\n`);
      e.r.write('graphify-out/.graphify_update_status.json', '{"state":"finalized"}');
      e.r.write('docs/IMPLEMENTATION-LADDER.md', ladder);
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
  });

  describe('dispatch_goldfish purge', () => {
    const block = (id: string, status: string): string => `## Phase \`${id}\`: Title\n\n* **Status:** ${status}\n\n---\n\n`;
    const seeded = (): Env => {
      const e = setup({ hub: false });
      e.r.write('docs/IMPLEMENTATION-LADDER.md', [block(ID, 'READY'), block('PX-2', 'IN_PROGRESS'), block('PX-3', 'READY'), block('PX-4', 'READY'), block('PX-5', 'DONE')].join(''));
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
      await expect(dispatch(e, { model: 'claude-opus-5-5' })).rejects.toThrow();
      expect(existsSync(e.tmp('phase-PX-4-slice.md'))).toBe(true);
    });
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
    expect(search('/repo/docs/adr')).toBe('allow');
    expect(search('/repo/docs/KNOWN-INCONSISTENCIES.md')).toBe('allow');
    expect(search('/repo/docs/KNOWN-INCONSISTENCIES.md.bak')).toBe('deny');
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
  });
});
