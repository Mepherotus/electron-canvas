/**
 * @module tests/scripts/ladder-cli.test.ts — Regression tests for TODO parsing, note ordering, literal text handling, status validation and the tech-debt ledger in `scripts/ladder.ts`.
 * @scope Unit-tests `parseLadder`, `formatBriefEnvelope`, `validateLadder`, debt parsing/validation/formatting, BLOCKED preservation, promotion and both fingerprints on a fixture ladder and on the real ladder (read-only); runs the real CLI in disposable repositories to check `note`, `status-set`, `scaffold`, `debt list|add|close`, `debt-gate` and envelope injection.
 * @anti-scope Must never edit this repository's `docs/ladder/`; CLI cases run on a fixture in a temp repo.
 * @invariants
 * - THE tests SHALL fail if any `[Handoff Note]` of the real ladder is missing from its phase's brief.
 * - THE tests SHALL fail if debt add/list/close/debt-gate or validate accepts malformed §3 tables, duplicate or invalid rows, unknown/DONE owners or OPEN rows on DONE phases, if an OPEN row still allows DONE, or if explicit BLOCKED phases are promoted/reported READY.
 * - THE tests SHALL fail if `note` places a note anywhere but the end of the TODO section.
 * - THE tests SHALL fail if a replacement pattern in free text changes any other ladder text.
 * - THE tests SHALL fail if `validate` accepts a status outside `READY`, `IN_PROGRESS`, `BLOCKED` and `DONE`.
 * - THE tests SHALL fail if `validate` accepts a matrix row of an unfinished phase that resolves to other phases than its block, or rejects a DONE row or an equivalent range.
 * - THE tests SHALL fail if `scaffold` leaves a neighbouring matrix row behind its block.
 * - THE tests SHALL fail if the handoff stops inlining `references/worker-contract.md`, the Goldfish prompt stops inlining `references/goldfish-contract.md`, or the slice regains worker closeout text.
 * - THE tests SHALL fail if an open phase's prompt restates the Worker Contract.
 * @see ../../scripts/ladder.ts
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { generateElephantPack } from '../../scripts/elephant-pack.js';
import {
  ALLOWED_EFFORTS,
  INTERNAL_PHASE_ID_PATTERN,
  LADDER_INDEX_REL,
  LADDER_PHASES_REL,
  PUBLIC_TOKEN_REDACTION_SOURCE,
  PUBLIC_TOKEN_REDACTION_TEST,
  canonicalizeMetadataModel,
  checkHandoff,
  coldSliceRelPath,
  computePromotedOnDone,
  extractCodeFitAppendix,
  formatBriefEnvelope,
  formatCitedDebtSections,
  formatDagStatusTable,
  formatGoldfishPrompt,
  formatHandoff,
  formatImplementableNodesReport,
  formatOpenDebtSection,
  formatPromptEnvelope,
  formatSliceEnvelope,
  formatWorkerCloseout,
  goldfishPromptRelPath,
  handoffFingerprint,
  handoffRelPath,
  hasCodeFitPass,
  lintMutationRegression,
  loadGoldfishContract,
  loadLadder,
  loadWorkerContract,
  noteGrowthWarning,
  openDebtForPhase,
  parseDebtLedger,
  parseLadder,
  parsePackCommand,
  roleContractRelPath,
  saveLadder,
  sliceRelPath,
  validateDebtLedger,
  validateLadder,
  wrapContinuationLines,
  type DebtRow,
} from '../../scripts/ladder.js';
import { REPO_ROOT, childEnv, makeTmpRepo, type TmpRepo } from './helpers/tmpRepo.js';

const phaseBlock = (
  id: string,
  status: string,
  todos: string[],
  up = '—',
  down = '—',
  release: string | null = 'internal',
  roadmap?: string,
): string =>
  [
    `## Phase \`${id}\`: Title of ${id}`,
    '',
    `* **Phase ID:** \`${id}\``,
    `* **Status:** ${status}`,
    ...(release !== null ? [`* **Release:** ${release}`] : []),
    ...(roadmap !== undefined ? [`* **Roadmap:** ${roadmap}`] : []),
    `* **Depends On (Upstream):** ${up}`,
    `* **Depended On By (Downstream):** ${down}`,
    '* **Functional Description:**',
    '  * Does a thing.',
    '* **Architectural / Design Description:**',
    '  * Somehow.',
    '* **Prompt Metadata:**',
    '  * **Model:** `M` | **Mode:** `Normal` | **Effort:** `Low` | **Budget:** `< 10 tasks`',
    '* **Prompt for the Implementation Agent:**',
    '  ```markdown',
    '  Do it.',
    '  ```',
    '* **Missing Information / TODOs:**',
    ...todos.map((t) => `  * ${t}`),
  ].join('\n');

const FIRST = '**Checkpoint `P1-1`:** first entry.';
const OLD_NOTE = '**[Handoff Note]:** older note.';
const CONTRACT = '1. **A contract rule.** Follow it.';
const GOLDFISH_RULE = 'Write `.agent/tmp/phase-<ID>-goldfish.md`.';
const CONTRACT_FILES = {
  [roleContractRelPath('worker')]: `# Worker Contract\n\n${CONTRACT}\n`,
  [roleContractRelPath('goldfish')]: `# Goldfish Contract\n\n${GOLDFISH_RULE}\n`,
};

const firstStatusToken = (status: string): string => status.split(/\s+/)[0] ?? status;

const fixture = (statusP2 = 'READY', extraTodo: string[] = []): string =>
  [
    '# Ladder',
    '',
    '## Master Execution Matrix',
    '',
    '| Order | Phase | Status | Title | Up | Down | Model | Mode | Effort |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    '| **1** | **`P1`** | `READY` | Title of P1 | — | — | M | `Normal` | `Low` |',
    `| **2** | **\`P2\`** | \`${firstStatusToken(statusP2)}\` | Title of P2 | — | — | M | \`Normal\` | \`Low\` |`,
    '',
    phaseBlock('P1', 'READY', [FIRST, OLD_NOTE]),
    '',
    '---',
    '',
    phaseBlock('P2', statusP2, ['**Checkpoint `P2-1`:** only entry.', ...extraTodo]),
    '',
  ].join('\n');

interface DagPhase {
  id: string;
  status?: string;
  up?: string;
  down?: string;
  rowUp?: string;
  rowDown?: string;
}

/** A ladder whose matrix cells equal the block lines unless `rowUp` / `rowDown` override them. */
const dagFixture = (dagPhases: readonly DagPhase[], extraRows: string[] = []): string =>
  [
    '## Master Execution Matrix',
    '',
    '| Order | Phase | Status | Title | Up | Down | Model | Mode | Effort |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    ...dagPhases.map(
      (p, i) =>
        `| **${i + 1}** | **\`${p.id}\`** | \`${firstStatusToken(p.status ?? 'READY')}\` | Title | ${p.rowUp ?? p.up ?? '—'} | ${p.rowDown ?? p.down ?? '—'} | M | \`Normal\` | \`Low\` |`,
    ),
    ...extraRows,
    '',
    ...dagPhases.flatMap((p) => [
      phaseBlock(p.id, p.status ?? 'READY', ['Entry.'], p.up, p.down),
      '',
      '---',
      '',
    ]),
  ].join('\n');

/** Splits a combined fixture string into `docs/ladder/INDEX.md` + `docs/ladder/phases/*.md`. */
const splitFixtureFiles = (md: string): Record<string, string> => {
  const firstPhase = md.search(/^## Phase `[^`<]/m);
  const indexMd = firstPhase === -1 ? md : `${md.slice(0, firstPhase).trimEnd()}\n`;
  const files: Record<string, string> = { [LADDER_INDEX_REL]: indexMd };
  for (const p of parseLadder(md)) {
    const body = p.rawBlock.replace(/\r?\n---\s*$/, '').trimEnd();
    files[`${LADDER_PHASES_REL}/${p.id}.md`] = `${body}\n`;
  }
  return files;
};

/** Reassembles a temp repo's split ladder into one string for assertions. */
const readCombinedLadder = (root: string): string => {
  const doc = loadLadder(root);
  return [doc.indexMd.trimEnd(), ...doc.phases.map((p) => p.rawBlock.trimEnd())].join('\n\n---\n\n') + '\n';
};

describe('parseLadder TODO section', () => {
  it('captures every entry and carries it into the brief', () => {
    const phases = parseLadder(fixture());
    const p1 = phases[0]!;
    expect(p1.todos).toContain(FIRST);
    expect(p1.todos).toContain(OLD_NOTE);
    expect(p1.todos).not.toContain('Phase `P2`');
    expect(formatBriefEnvelope(p1, phases)).toContain(OLD_NOTE);
  });

  it('captures the section of the last phase up to the end of the file', () => {
    const phases = parseLadder(fixture('READY', ['**[Handoff Note]:** tail note.']));
    expect(phases[1]!.todos).toContain('tail note.');
  });

  it('parses Release and Roadmap without crossing newlines on empty fields', () => {
    const emptyRelease = phaseBlock('P1', 'READY', ['Entry.'], '`P0`', '—', '', '');
    const parsedEmpty = parseLadder(emptyRelease)[0]!;
    expect(parsedEmpty.release).toBeUndefined();
    expect(parsedEmpty.roadmap).toBeUndefined();
    expect(parsedEmpty.dependsOn).toBe('`P0`');

    const withValues = phaseBlock('P2', 'READY', ['Entry.'], '—', '—', '`v2.0`', 'Public feature summary');
    const parsedWithValues = parseLadder(withValues)[0]!;
    expect(parsedWithValues.release).toBe('v2.0');
    expect(parsedWithValues.roadmap).toBe('Public feature summary');
  });

  it('keeps every handoff note of the real ladder in its brief', () => {
    const doc = loadLadder(REPO_ROOT);
    expect(doc.dirErrors).toEqual([]);
    const phases = doc.phases;
    let checked = 0;
    for (const phase of phases) {
      const brief = formatBriefEnvelope(phase, phases);
      for (const line of phase.rawBlock.split('\n')) {
        if (!line.startsWith('  * **[Handoff Note]:**')) continue;
        expect(brief, `${phase.id}: ${line.slice(0, 80)}`).toContain(line.trim());
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('reads the Mutation Regression field from the TODO section', () => {
    const [, p2] = parseLadder(fixture('READY', ['**Mutation Regression:** `P1`, `P9`']));
    expect(p2!.mutationRegression).toEqual(['P1', 'P9']);
    expect(parseLadder(fixture())[0]!.mutationRegression).toEqual([]);
  });
});

describe('worker closeout', () => {
  it('ends the brief and the handoff, so it is the last thing a worker reads', () => {
    const md = fixture();
    const phases = parseLadder(md);
    const closeout = formatWorkerCloseout('P1');
    expect(formatBriefEnvelope(phases[0]!, phases).endsWith(closeout)).toBe(true);
    expect(formatHandoff(CONTRACT, phases[0]!, phases).trimEnd().endsWith(closeout)).toBe(true);
  });

  it('names the gate, the mutation run, the friction log, done and the semantic proof', () => {
    const closeout = formatWorkerCloseout('P1');
    for (const key of ['npm run typecheck && npm test', 'docs/audits/P1-mutants.json', 'docs/logs/WORKER-LOG.md', 'npm run ladder done P1 --no-clip', 'npm run graph:semantic', '`finalized`', 'contract item 8', '`BLOCKED`']) {
      expect(closeout).toContain(key);
    }
  });

  it('stays compact, so it does not regrow into a second contract', () => {
    expect(Buffer.byteLength(formatWorkerCloseout('GPU-ONLY-4A'), 'utf8')).toBeLessThan(620);
  });
});

describe('role contracts', () => {
  it('reads the real worker and goldfish contracts without their title', () => {
    expect(loadWorkerContract(REPO_ROOT)).toContain('**Read the whole handoff,**');
    expect(loadWorkerContract(REPO_ROOT).startsWith('# ')).toBe(false);
    expect(loadGoldfishContract(REPO_ROOT)).toContain('**G5 Decomposition:**');
  });

  it('keeps the numbered items that logs and the closeout cite', () => {
    const contract = loadWorkerContract(REPO_ROOT);
    for (let item = 1; item <= 9; item += 1) expect(contract).toMatch(new RegExp(`^${item}\\. \\*\\*`, 'm'));
  });

  it('returns nothing for a missing contract', () => {
    expect(loadWorkerContract(`${REPO_ROOT}/does-not-exist`)).toBe('');
  });
});

describe('slice and goldfish prompt', () => {
  const withFocus = (): ReturnType<typeof parseLadder> => parseLadder(fixture('READY', ['**Goldfish Focus:** Recompute the budget.']));

  it('leaves worker closeout text out of the slice and keeps the spec and notes', () => {
    const phases = parseLadder(fixture());
    const slice = formatSliceEnvelope(phases[0]!, phases);
    expect(slice).toContain('Does a thing.');
    expect(slice).toContain(OLD_NOTE);
    expect(slice).toContain('Do it.');
    expect(slice).not.toContain('Closeout Checklist');
    expect(slice).not.toContain('Worker Contract');
    expect(slice).toContain(roleContractRelPath('worker'));
    expect(slice).toContain(goldfishPromptRelPath('P1'));
  });

  it('inlines the contract with the phase ID filled in', () => {
    const phases = parseLadder(fixture());
    const prompt = formatGoldfishPrompt(GOLDFISH_RULE, phases[0]!);
    expect(prompt).toContain('Write `.agent/tmp/phase-P1-goldfish.md`.');
    expect(prompt).toContain(sliceRelPath('P1'));
    expect(prompt).not.toContain('Phase Focus');
  });

  it('moves Goldfish Focus into the prompt and out of what readers see', () => {
    const phases = withFocus();
    expect(formatGoldfishPrompt(GOLDFISH_RULE, phases[1]!)).toContain('Recompute the budget.');
    expect(formatSliceEnvelope(phases[1]!, phases)).not.toContain('Recompute the budget.');
    expect(formatBriefEnvelope(phases[1]!, phases)).not.toContain('Recompute the budget.');
  });

  it('keeps Goldfish Focus inside the fingerprint, so a change reissues the handoff', () => {
    const plain = parseLadder(fixture())[1]!;
    expect(handoffFingerprint(CONTRACT, withFocus()[1]!)).not.toBe(handoffFingerprint(CONTRACT, plain));
  });
});

describe('noteGrowthWarning', () => {
  const notes = (count: number, size: number): string[] =>
    Array.from({ length: count }, (_, idx) => `**[Handoff Note]:** ${idx} ${'x'.repeat(size)}`);
  const warning = (todo: string[]): string | null => noteGrowthWarning(parseLadder(fixture('READY', todo))[1]!);

  it('stays quiet at the limits and warns above them', () => {
    expect(warning(notes(9, 10))).toBeNull();
    expect(warning(notes(11, 10))).toMatch(/Phase P2 notes .*Note Compaction Rule/);
    expect(warning(notes(1, 4100))).toMatch(/Phase P2 notes/);
  });

  it('does not count the Goldfish Focus line', () => {
    expect(warning([`**Goldfish Focus:** ${'x'.repeat(4100)}`])).toBeNull();
  });
});

describe('worker handoff file', () => {
  it('holds the contract, the spec and every note, and the prompt points at it', () => {
    const md = fixture();
    const phases = parseLadder(md);
    const text = formatHandoff(CONTRACT, phases[0]!, phases);
    expect(text).toContain(CONTRACT);
    expect(text).toContain('Does a thing.');
    expect(text).toContain(OLD_NOTE);
    expect(text.startsWith(`<!-- ladder-handoff phase=P1 fingerprint=${handoffFingerprint(CONTRACT, phases[0]!)} -->`)).toBe(true);
    const prompt = formatPromptEnvelope(phases[0]!);
    expect(prompt).toContain('npm run ladder start P1');
    expect(prompt).toContain(handoffRelPath('P1'));
    expect(prompt).toContain('Do not open `docs/ladder/`');
  });

  it('ignores the Status line but not the contract or a note', () => {
    const md = fixture();
    const base = handoffFingerprint(CONTRACT, parseLadder(md)[0]!);
    const status = md.replace('* **Status:** READY', '* **Status:** IN_PROGRESS');
    expect(handoffFingerprint(CONTRACT, parseLadder(status)[0]!)).toBe(base);
    expect(handoffFingerprint('1. A different rule.', parseLadder(md)[0]!)).not.toBe(base);
    const note = md.replace(OLD_NOTE, `${OLD_NOTE} More.`);
    expect(handoffFingerprint(CONTRACT, parseLadder(note)[0]!)).not.toBe(base);
  });

  it('reports a missing file', () => {
    const md = fixture();
    expect(checkHandoff(parseLadder(md)[0]!, REPO_ROOT + '/does-not-exist')).toMatch(/is missing; run npm run ladder handoff P1/);
  });

  it('leaves no open phase of the real ladder telling a worker to read the ladder', () => {
    const doc = loadLadder(REPO_ROOT);
    expect(doc.dirErrors).toEqual([]);
    for (const phase of doc.phases) {
      if (phase.status.startsWith('DONE')) continue;
      expect(phase.prompt, phase.id).not.toContain('Read `docs/IMPLEMENTATION-LADDER.md`');
      expect(phase.prompt, phase.id).not.toContain('top of `docs/IMPLEMENTATION-LADDER.md`');
      expect(phase.prompt, phase.id).not.toContain('Read `docs/ladder/`');
      expect(phase.prompt, phase.id).not.toContain('Follow the Worker Contract');
      expect(phase.prompt, phase.id).not.toContain('Keep your reasoning');
    }
  });
});

describe('validateLadder', () => {
  const errors = (md: string): string[] => validateLadder(md, parseLadder(md)).errors;

  it('accepts every status form the CLI writes', () => {
    for (const status of ['READY', 'IN_PROGRESS', 'DONE', 'BLOCKED', 'BLOCKED (P1)']) {
      expect(errors(fixture(status)), status).toEqual([]);
    }
  });

  it.each(['MAYBE', 'ready', 'BLOCKED(P1)', 'DONE-ish'])('rejects status %s', (status) => {
    expect(errors(fixture(status)).join('\n')).toMatch(/Phase P2: invalid Status/);
  });

  it('rejects a Mutation Regression token that names no phase', () => {
    expect(errors(fixture('READY', ['**Mutation Regression:** `P9`'])).join('\n')).toMatch(
      /Phase P2: unresolved reference `P9` in "Mutation Regression"/,
    );
  });

  it('canonicalizes Gemini 4 Neon, Gemini Helium, Orchestrator (Neon), legacy Gemini Argon, and DeepSeek 4.1 Flash metadata and validates Effort levels including Max', () => {
    expect(canonicalizeMetadataModel('gemini-4-neon-xhigh')).toBe('Gemini 4 Neon');
    expect(canonicalizeMetadataModel('gemini-4-neon-high')).toBe('Gemini 4 Neon');
    expect(canonicalizeMetadataModel('gemini-4-neon-medium')).toBe('Gemini 4 Neon');
    expect(canonicalizeMetadataModel('gemini-4-neon-low')).toBe('Gemini 4 Neon');
    expect(canonicalizeMetadataModel('Gemini Neon')).toBe('Gemini 4 Neon');
    expect(canonicalizeMetadataModel('Gemini 4 Neon')).toBe('Gemini 4 Neon');
    expect(canonicalizeMetadataModel('gemini-helium-xhigh')).toBe('Gemini Helium');
    expect(canonicalizeMetadataModel('gemini-helium-high')).toBe('Gemini Helium');
    expect(canonicalizeMetadataModel('gemini-helium-medium')).toBe('Gemini Helium');
    expect(canonicalizeMetadataModel('gemini-helium-low')).toBe('Gemini Helium');
    expect(canonicalizeMetadataModel('Gemini Helium')).toBe('Gemini Helium');
    expect(canonicalizeMetadataModel('`gemini-helium-low`')).toBe('Gemini Helium');
    expect(canonicalizeMetadataModel('gemini-pro-orchestrator-neon')).toBe('Orchestrator (Neon)');
    expect(canonicalizeMetadataModel('Gemini Argon')).toBe('Gemini Argon');
    expect(canonicalizeMetadataModel('gemini-4-argon-high')).toBe('Gemini Argon');
    expect(canonicalizeMetadataModel('deepseek-flash')).toBe('DeepSeek 4.1 Flash');
    expect(canonicalizeMetadataModel('DeepSeek 4.1 Flash')).toBe('DeepSeek 4.1 Flash');
    expect(canonicalizeMetadataModel('`deepseek-flash`')).toBe('DeepSeek 4.1 Flash');
    expect(canonicalizeMetadataModel('claude-opus-5-6')).toBe('Claude Opus 5.6');
    expect(canonicalizeMetadataModel('Claude Opus 5.6')).toBe('Claude Opus 5.6');
    expect(canonicalizeMetadataModel('claude-sonnet-5-6')).toBe('Claude Sonnet 5.6');
    expect(canonicalizeMetadataModel('Claude Sonnet 5.6')).toBe('Claude Sonnet 5.6');
    expect(canonicalizeMetadataModel('Custom Fixture Model')).toBe('Custom Fixture Model');
    expect([...ALLOWED_EFFORTS]).toEqual(['Low', 'Medium', 'High', 'XHigh', 'Extra', 'Max']);
    expect(loadWorkerContract(REPO_ROOT)).toContain('Zero-red-assertion closeout invariant');
    expect(formatWorkerCloseout('P1')).toContain('0 red tests');

    for (const effort of ['Low', 'Medium', 'High', 'XHigh', 'Extra', 'Max']) {
      const md = fixture().replace('**Effort:** `Low`', `**Effort:** \`${effort}\``).replace('**Model:** `M`', '**Model:** `DeepSeek 4.1 Flash`');
      expect(errors(md), effort).toEqual([]);
    }
    const invalidEffort = fixture().replace('**Effort:** `Low`', '**Effort:** `Turbo`');
    expect(errors(invalidEffort).join('\n')).toMatch(/invalid Effort "Turbo"/);
  });

  it('validates Release and Roadmap with requireRelease override', () => {
    const missingRelease = fixture().replace(/\* \*\*Release:\*\* internal\n/, '');
    expect(errors(missingRelease)).toContain('Phase P1: missing "* **Release:**" field.');
    expect(
      validateLadder(missingRelease, parseLadder(missingRelease), null, [], { requireRelease: false }).errors,
    ).toEqual([]);

    const invalidRelease = fixture().replace('* **Release:** internal', '* **Release:** v9.9');
    expect(errors(invalidRelease)).toContain(
      'Phase P1: invalid Release "v9.9". Allowed: v2.0 | v2.1 | v2.2 | v3.0 | internal.',
    );
    expect(
      validateLadder(invalidRelease, parseLadder(invalidRelease), null, [], { requireRelease: false }).errors,
    ).toContain('Phase P1: invalid Release "v9.9". Allowed: v2.0 | v2.1 | v2.2 | v3.0 | internal.');

    const missingRoadmap = fixture().replace('* **Release:** internal', '* **Release:** v2.0');
    expect(errors(missingRoadmap)).toContain(
      'Phase P1: missing "* **Roadmap:**" summary (required when Release is "v2.0").',
    );
    expect(
      validateLadder(missingRoadmap, parseLadder(missingRoadmap), null, [], { requireRelease: false }).errors,
    ).toEqual([]);

    const validPublic = fixture().replace(
      '* **Release:** internal',
      '* **Release:** v2.0\n* **Roadmap:** Public summary line',
    );
    expect(errors(validPublic)).toEqual([]);
  });
});

describe('validateLadder matrix drift', () => {
  const errors = (md: string): string[] => validateLadder(md, parseLadder(md)).errors;
  const P1: DagPhase = { id: 'P1', down: '`P2`' };

  it('accepts the real ladder', () => {
    const doc = loadLadder(REPO_ROOT);
    expect(doc.dirErrors).toEqual([]);
    expect(validateLadder(doc.indexMd, doc.phases, null, doc.dirErrors).errors).toEqual([]);
  });

  it('flags Matrix Status column drift on both active and DONE rows', () => {
    const active = dagFixture([{ id: 'P1', status: 'READY' }]).replace(
      '| **1** | **`P1`** | `READY` |',
      '| **1** | **`P1`** | `BLOCKED` |',
    );
    expect(errors(active).join('\n')).toMatch(
      /Phase P1: matrix "Status" differs from its block \(matrix: BLOCKED; block: READY\)/,
    );
    const done = dagFixture([{ id: 'P1', status: 'DONE' }]).replace(
      '| **1** | **`P1`** | `DONE` |',
      '| **1** | **`P1`** | `READY` |',
    );
    expect(errors(done).join('\n')).toMatch(
      /Phase P1: matrix "Status" differs from its block \(matrix: READY; block: DONE\)/,
    );
  });

  it('names a phase the row omits from either column', () => {
    expect(errors(dagFixture([{ ...P1, rowDown: '—' }, { id: 'P2', up: '`P1`' }]))).toEqual([
      'Phase P1: matrix "Downstream Deps" differs from its block (missing: P2; extra: none).',
    ]);
    expect(errors(dagFixture([P1, { id: 'P2', up: '`P1`', rowUp: '—' }]))).toEqual([
      'Phase P2: matrix "Upstream Deps" differs from its block (missing: P1; extra: none).',
    ]);
  });

  it('names a phase only the row has', () => {
    const md = dagFixture([P1, { id: 'P2', up: '`P1`', rowDown: '`P1`' }]);
    expect(errors(md)).toEqual([
      'Phase P2: matrix "Downstream Deps" differs from its block (missing: none; extra: P1).',
    ]);
  });

  it('treats a row token that names no phase as drift', () => {
    const md = dagFixture([P1, { id: 'P2', up: '`P1`', rowUp: '`P1`, `P9`' }]);
    expect(errors(md)).toEqual(['Phase P2: unresolved reference `P9` in matrix "Upstream Deps".']);
  });

  it('expands ranges on both sides in block order', () => {
    const phases: DagPhase[] = [
      { id: 'P1' },
      { id: 'P2' },
      { id: 'P3' },
      { id: 'P4', up: '`P1`, `P2`, `P3`', rowUp: '`P1`–`P3`' },
      { id: 'P5', up: '`P1`–`P3`', rowUp: '`P1`, `P2`, `P3`' },
    ];
    expect(errors(dagFixture(phases))).toEqual([]);
    expect(errors(dagFixture([...phases.slice(0, 3), { id: 'P4', up: '`P1`, `P3`', rowUp: '`P1`–`P3`' }]))).toEqual([
      'Phase P4: matrix "Upstream Deps" differs from its block (missing: none; extra: P2).',
    ]);
  });

  it('ignores the row of a DONE phase by its block status', () => {
    const drifted: DagPhase = { id: 'P1', down: '`P2`', rowDown: '—' };
    expect(errors(dagFixture([{ ...drifted, status: 'DONE' }, { id: 'P2', up: '`P1`' }]))).toEqual([]);
    expect(errors(dagFixture([{ ...drifted, status: 'BLOCKED (P2)' }, { id: 'P2', up: '`P1`' }])).join('\n')).toMatch(
      /Phase P1: matrix "Downstream Deps"/,
    );
  });

  it('requires a row for every unfinished phase and a block for every row', () => {
    const noRow = dagFixture([P1, { id: 'P2', up: '`P1`' }]).replace(/^\| \*\*2\*\*.*\n/m, '');
    expect(errors(noRow)).toEqual(['Phase P2: missing Master Execution Matrix row.']);

    const doneNoRow = dagFixture([P1, { id: 'P2', up: '`P1`', status: 'DONE' }]).replace(/^\| \*\*2\*\*.*\n/m, '');
    expect(errors(doneNoRow)).toEqual([]);

    const extraRow = '| **9** | **`P9`** | `READY` | Title | — | — | M | `Normal` | `Low` |';
    expect(errors(dagFixture([{ id: 'P1' }], [extraRow]))).toEqual([
      'Phase P9: Master Execution Matrix row has no phase block.',
    ]);
  });

  it('rejects a duplicate row, a row with shifted columns and a ladder without a matrix', () => {
    const dup = '| **2** | **`P1`** | `READY` | Title | — | — | M | `Normal` | `Low` |';
    expect(errors(dagFixture([{ id: 'P1' }], [dup]))).toEqual([
      'Phase P1: duplicate Master Execution Matrix row.',
    ]);

    const shifted = '| **2** | **`P2`** | `READY` | Title | with pipe | — | — | M | `Normal` | `Low` |';
    expect(errors(dagFixture([{ id: 'P1' }], [shifted])).join('\n')).toContain(
      `Malformed Master Execution Matrix row: ${shifted}`,
    );

    const noMatrix = dagFixture([{ id: 'P1' }]).replace('## Master Execution Matrix', '## Renamed');
    expect(errors(noMatrix)).toEqual(['Missing "## Master Execution Matrix" table.']);
  });
});

const DEBT_HEADER_LINES = [
  '| Debt ID | Category | Summary | Owning Phase | Release | Status | Verification |',
  '|---|---|---|---|---|---|---|',
];

const debtLedger = (rows: string[]): string =>
  [
    '# Known Inconsistencies',
    '',
    '## 1. Resolved',
    '',
    '---',
    '',
    '## 3. Structured Tech-Debt, Discrete-PIC & Harness Ledger',
    '',
    'Canonical ledger.',
    '',
    ...DEBT_HEADER_LINES,
    ...rows,
    '',
    '---',
    '',
    '## 4. Portability',
    '',
  ].join('\n');

const debtRowLine = (id: string, owner: string, status = 'OPEN', extra: { summary?: string; verification?: string } = {}): string =>
  `| \`${id}\` | Harness | ${extra.summary ?? `Row ${id}`} | \`${owner}\` | \`v2.0\` | \`${status}\` | ${extra.verification ?? `Verify ${id}`} |`;

const sampleDebtRow = (over: Partial<DebtRow> = {}): DebtRow => ({
  id: 'DEBT-99',
  category: 'Harness',
  summary: 'stale row',
  owner: 'P2',
  release: 'v2.0',
  status: 'OPEN',
  verification: 'test closes it',
  ...over,
});

describe('debt ledger parsing and helpers', () => {
  const phases = parseLadder(
    dagFixture([
      { id: 'P1', status: 'DONE' },
      { id: 'P2', status: 'READY' },
      { id: 'P3', status: 'READY' },
    ]),
  );

  it('parses escaped-pipe rows without shifting columns and keeps the escaped cell text', () => {
    const md = debtLedger([
      '| `DEBT-05` | Measurement | `Conductor \\| P` path | `P2` | `v2.0` | `CLOSED` | `\\|dc7125 - dIns7125\\|` |',
      '| `DEBT-08` | Operator | plain summary | `P2` | `v2.0` | `CLOSED` | done |',
    ]);
    const parsed = parseDebtLedger(md);
    expect(parsed.failures).toEqual([]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toMatchObject({
      id: 'DEBT-05',
      summary: '`Conductor \\| P` path',
      status: 'CLOSED',
      verification: '`\\|dc7125 - dIns7125\\|`',
    });
    expect(parsed.rows[1]!.id).toBe('DEBT-08');
  });

  it('fails closed on missing heading/header, malformed rows, duplicates and invalid status', () => {
    expect(parseDebtLedger('# Known\n').failures.join('\n')).toMatch(/missing "## 3\. Structured Tech-Debt/);
    expect(parseDebtLedger(debtLedger([]).replace(DEBT_HEADER_LINES[0]!, '| Debt ID | Category | | Owning Phase | Release | Status | Verification |')).failures.join('\n')).toMatch(/expected 7-column header/);
    expect(parseDebtLedger(debtLedger(['| `DEBT-01` | Cat | too short |'])).failures.join('\n')).toMatch(/malformed row \(expected 7 columns, got 3\)/);
    expect(parseDebtLedger(debtLedger([debtRowLine('DEBT-01', 'P2'), debtRowLine('DEBT-01', 'P2')])).failures.join('\n')).toMatch(/duplicate debt ID `DEBT-01`/);
    expect(parseDebtLedger(debtLedger([debtRowLine('DEBT-01', 'P2', 'MAYBE')])).failures.join('\n')).toMatch(/invalid Status "MAYBE"/);
  });

  it('validates unknown owners and OPEN rows on DONE phases', () => {
    expect(validateDebtLedger(debtLedger([debtRowLine('DEBT-01', 'P9')]), phases).join('\n')).toMatch(/unknown Owning Phase `P9`/);
    expect(validateDebtLedger(debtLedger([debtRowLine('DEBT-01', 'P1', 'OPEN')]), phases).join('\n')).toMatch(/Status OPEN while Owning Phase `P1` is DONE/);
    expect(validateDebtLedger(debtLedger([debtRowLine('DEBT-01', 'P1', 'CLOSED')]), phases)).toEqual([]);
  });

  it('filters open rows, formats the owned section, and gates closeout', () => {
    const rows = [
      sampleDebtRow({ id: 'DEBT-01', owner: 'P2', status: 'OPEN' }),
      sampleDebtRow({ id: 'DEBT-02', owner: 'P2', status: 'CLOSED' }),
      sampleDebtRow({ id: 'DEBT-03', owner: 'P3', status: 'OPEN' }),
    ];
    expect(openDebtForPhase(rows, 'p2').map((r) => r.id)).toEqual(['DEBT-01']);
    const section = formatOpenDebtSection('P2', openDebtForPhase(rows, 'P2'));
    expect(section).toBe(
      '## Open Tech-Debt & Harness Items (Owned by P2)\n\n* **`DEBT-01` (Harness, `v2.0`):** stale row *(Verification: test closes it)*',
    );
    expect(formatOpenDebtSection('P2', [])).toBe('');
  });

  it('emits Mutation Regression once before Functional Description and injects open debt below notes', () => {
    const md = fixture('READY', ['**Mutation Regression:** `P1`']);
    const parsed = parseLadder(md);
    const p2 = parsed[1]!;
    const debt = sampleDebtRow({ owner: 'P2' });
    const brief = formatBriefEnvelope(p2, parsed, [debt]);
    expect(brief.match(/- \*\*Mutation Regression:\*\* `P1`/g)).toHaveLength(1);
    expect(brief.indexOf('- **Mutation Regression:** `P1`')).toBeLessThan(brief.indexOf('## Functional Description'));
    expect(brief.indexOf('## Open Checkpoints / Notes')).toBeLessThan(brief.indexOf('## Open Tech-Debt & Harness Items (Owned by P2)'));
    expect(brief.indexOf('## Open Tech-Debt & Harness Items (Owned by P2)')).toBeLessThan(brief.indexOf('## Agent Prompt'));
    expect(brief).toContain('* **`DEBT-99` (Harness, `v2.0`):** stale row *(Verification: test closes it)*');
    expect(formatSliceEnvelope(p2, parsed, [debt])).toContain('## Open Tech-Debt & Harness Items (Owned by P2)');
    expect(formatHandoff(CONTRACT, p2, parsed, [debt])).toContain('## Open Tech-Debt & Harness Items (Owned by P2)');
  });

  it('mixes open debt rows into handoffFingerprint only when non-empty', () => {
    const parsed = parseLadder(fixture());
    const target = parsed[1]!;
    const base = handoffFingerprint(CONTRACT, target);
    expect(handoffFingerprint(CONTRACT, target, [])).toBe(base);
    const debt = sampleDebtRow({ owner: 'P2' });
    expect(handoffFingerprint(CONTRACT, target, [debt])).not.toBe(base);
    expect(handoffFingerprint(CONTRACT, target, [{ ...debt, verification: 'changed' }])).not.toBe(
      handoffFingerprint(CONTRACT, target, [debt]),
    );
  });

  it('preserves explicit BLOCKED status in tables, implementable reports and next selection', () => {
    const md = dagFixture([
      { id: 'P1', status: 'DONE' },
      { id: 'P2', status: 'BLOCKED (P1)', up: '`P1`' },
      { id: 'P3', status: 'READY' },
    ]);
    const parsed = parseLadder(md);
    const table = formatDagStatusTable(parsed);
    expect(table.split('\n').find((line) => line.startsWith('P2 '))).toContain('BLOCKED (P1)');
    expect(table).toMatch(/DONE: 1 .*READY: 1 .*BLOCKED: 1/);
    const report = formatImplementableNodesReport(parsed);
    expect(report).toContain('Phase `P3` [READY]');
    expect(report).not.toContain('● Phase `P2`');
    expect(report).toContain('Phase `P2` — waiting on: BLOCKED (P1)');
  });
});

describe('ladder CLI writes', () => {
  let repo: TmpRepo | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
  });
  const setup = (opts: { debt?: string } = {}): TmpRepo => {
    const files: Record<string, string> = {
      ...splitFixtureFiles(fixture()),
      ...CONTRACT_FILES,
    };
    if (opts.debt !== undefined) files['docs/KNOWN-INCONSISTENCIES.md'] = opts.debt;
    repo = makeTmpRepo({ files });
    return repo;
  };
  const ladder = (r: TmpRepo, ...args: string[]) =>
    spawnSync(process.execPath, [join(REPO_ROOT, 'node_modules/tsx/dist/cli.mjs'), join(REPO_ROOT, 'scripts/ladder.ts'), ...args], {
      cwd: r.root,
      env: childEnv(),
      encoding: 'utf8',
      timeout: 60_000,
    });
  const text = (r: TmpRepo): string => readCombinedLadder(r.root);
  const indexText = (r: TmpRepo): string => readFileSync(join(r.root, LADDER_INDEX_REL), 'utf8');
  const phaseText = (r: TmpRepo, id: string): string => readFileSync(join(r.root, `${LADDER_PHASES_REL}/${id}.md`), 'utf8');

  it('note appends after the last entry and modifies only that phase file', () => {
    const r = setup();
    const indexBefore = indexText(r);
    const p2Before = phaseText(r, 'P2');
    expect(ladder(r, 'note', 'P1', 'second').status).toBe(0);
    expect(ladder(r, 'note', 'P1', 'third').status).toBe(0);
    expect(phaseText(r, 'P1')).toBe(
      `${phaseBlock('P1', 'READY', [FIRST, OLD_NOTE, '**[Handoff Note]:** second', '**[Handoff Note]:** third'])}\n`,
    );
    expect(indexText(r)).toBe(indexBefore);
    expect(phaseText(r, 'P2')).toBe(p2Before);
  }, 60_000);

  it('note appends to the last phase at the end of the file', () => {
    const r = setup();
    expect(ladder(r, 'note', 'P2', 'tail').status).toBe(0);
    expect(phaseText(r, 'P2').trimEnd().endsWith('only entry.\n  * **[Handoff Note]:** tail')).toBe(true);
  }, 30_000);

  it.each(['cost $& here', "quote $' here", 'tick $` here', 'double $$ here'])('note keeps %s literal', (note) => {
    const r = setup();
    expect(ladder(r, 'note', 'P1', note).status).toBe(0);
    expect(phaseText(r, 'P1')).toBe(`${phaseBlock('P1', 'READY', [FIRST, OLD_NOTE, `**[Handoff Note]:** ${note}`])}\n`);
  }, 30_000);

  it('start refuses a missing or stale handoff and accepts a current one', () => {
    const r = setup();
    const missing = ladder(r, 'start', 'P1');
    expect(missing.status).toBe(1);
    const before = text(r);
    expect(missing.stderr).toMatch(/Refusing to start Phase P1: .* is missing/);
    expect(text(r)).toBe(before);

    expect(ladder(r, 'note', 'P1', 'Code-fit pass 2026-11-04: checked.').status).toBe(0);
    const written = ladder(r, 'handoff', 'P1', '--no-clip');
    expect(written.status, written.stderr).toBe(0);
    expect(written.stdout).toContain(handoffRelPath('P1'));
    expect(readFileSync(join(r.root, handoffRelPath('P1')), 'utf8')).toContain(CONTRACT);

    expect(ladder(r, 'note', 'P1', 'late change').status).toBe(0);
    const stale = ladder(r, 'start', 'P1');
    expect(stale.status).toBe(1);
    expect(stale.stderr).toMatch(/is stale/);

    expect(ladder(r, 'handoff', 'P1', '--no-clip').status).toBe(0);
    expect(ladder(r, 'start', 'P1').status).toBe(0);
    expect(text(r)).toContain('* **Status:** IN_PROGRESS');
  }, 60_000);

  it('handoff refuses a phase without a code-fit pass and writes nothing', () => {
    const r = setup();
    const refused = ladder(r, 'handoff', 'P1', '--no-clip');
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/Refusing to write a handoff for Phase P1: run the code-fit pass/);
    expect(existsSync(join(r.root, handoffRelPath('P1')))).toBe(false);
  }, 30_000);

  it('a note that only mentions the pass does not satisfy the gate', () => {
    const r = setup();
    expect(ladder(r, 'note', 'P1', 'Skipped the code-fit pass for now.').status).toBe(0);
    expect(ladder(r, 'handoff', 'P1', '--no-clip').status).toBe(1);
  }, 30_000);

  it('export-slice warns without a code-fit pass and stays quiet with one', () => {
    const r = setup();
    const warned = ladder(r, 'export-slice', 'P1', '--no-clip');
    expect(warned.status).toBe(0);
    expect(warned.stderr).toMatch(/Phase P1 has no code-fit pass yet/);
    expect(ladder(r, 'note', 'P1', 'Code-fit pass 2026-11-04: checked.').status).toBe(0);
    const quiet = ladder(r, 'export-slice', 'P1', '--no-clip');
    expect(quiet.status).toBe(0);
    expect(quiet.stderr).not.toMatch(/code-fit pass/);
    expect(existsSync(join(r.root, sliceRelPath('P1')))).toBe(true);
    expect(readFileSync(join(r.root, goldfishPromptRelPath('P1')), 'utf8')).toContain('phase-P1-goldfish.md');
  }, 60_000);

  it('a stale contract refuses start, and a missing contract refuses handoff and export-slice', () => {
    const r = setup();
    expect(ladder(r, 'note', 'P1', 'Code-fit pass 2026-11-04: checked.').status).toBe(0);
    expect(ladder(r, 'handoff', 'P1', '--no-clip').status).toBe(0);
    r.write(roleContractRelPath('worker'), '# Worker Contract\n\n1. Changed.\n');
    const stale = ladder(r, 'start', 'P1');
    expect(stale.status).toBe(1);
    expect(stale.stderr).toMatch(/is stale/);
    rmSync(join(r.root, roleContractRelPath('worker')));
    rmSync(join(r.root, roleContractRelPath('goldfish')));
    expect(ladder(r, 'handoff', 'P1', '--no-clip').stderr).toMatch(/worker-contract\.md is missing or empty/);
    expect(ladder(r, 'export-slice', 'P1', '--no-clip').stderr).toMatch(/goldfish-contract\.md is missing or empty/);
  }, 60_000);

  it('export-slice and handoff warn on note growth', () => {
    const r = setup();
    expect(ladder(r, 'note', 'P1', `Code-fit pass 2026-11-04: ${'x'.repeat(4100)}`).status).toBe(0);
    expect(ladder(r, 'export-slice', 'P1', '--no-clip').stderr).toMatch(/Note Compaction Rule/);
    expect(ladder(r, 'handoff', 'P1', '--no-clip').stderr).toMatch(/Note Compaction Rule/);
  }, 60_000);

  it('--help lists the subcommands without a ladder present', () => {
    const r = setup();
    rmSync(join(r.root, 'docs/ladder'), { recursive: true, force: true });
    for (const flag of ['--help', '-h']) {
      const res = ladder(r, flag);
      expect(res.status, res.stderr).toBe(0);
      for (const key of ['export-slice <ID>', 'handoff <ID>', 'scaffold <ID>', 'status-set <ID>', '--no-clip']) expect(res.stdout).toContain(key);
    }
  }, 60_000);

  it('done names a promoted phase that still needs its code-fit pass', () => {
    repo = makeTmpRepo({ files: { ...splitFixtureFiles(fixture('BLOCKED (P1)')), ...CONTRACT_FILES } });
    const done = ladder(repo, 'done', 'P1');
    expect(done.status, done.stderr).toBe(0);
    expect(done.stdout).toMatch(/Phase P2 needs its code-fit pass/);
  }, 30_000);

  it('status-set keeps a free-text reason literal and touches only INDEX.md and the target phase', () => {
    const r = setup();
    const p2Before = phaseText(r, 'P2');
    expect(ladder(r, 'status-set', 'P1', "BLOCKED (waiting on $' and $&)").status).toBe(0);
    expect(phaseText(r, 'P1')).toContain("* **Status:** BLOCKED (waiting on $' and $&)");
    expect(indexText(r)).toContain('| **1** | **`P1`** | `BLOCKED` |');
    expect(phaseText(r, 'P2')).toBe(p2Before);
  }, 30_000);

  it('scaffold keeps a free-text title literal', () => {
    const r = setup();
    const res = ladder(r, 'scaffold', 'P3', "Cost $' and $& title", '--after', 'P1');
    expect(res.status, res.stderr).toBe(0);
    const out = text(r);
    expect(out).toContain("## Phase `P3`: Cost $' and $& title");
    expect(out).toContain("| Cost $' and $& title |");
    expect(out.match(/^## Phase `P2`/gm)).toHaveLength(1);
    expect(out).not.toContain('Keep your reasoning');
    expect(out).not.toContain('npm run graph:semantic');
    expect(out).toContain('2. Add unit/integration tests covering the new behavior.');
  }, 30_000);

  it('scaffold keeps the matrix rows of both neighbours equal to their blocks', () => {
    const r = setup();
    const res = ladder(r, 'scaffold', 'P3', 'Middle', '--after', 'P1', '--before', 'P2');
    expect(res.status, res.stderr).toBe(0);
    const out = text(r);
    expect(out).toMatch(/^\| \*\*\d+\*\* \| \*\*`P1`\*\* \| `READY` \| Title of P1 \| — \| `P3` \| M \|/m);
    expect(out).toMatch(/^\| \*\*\d+\*\* \| \*\*`P2`\*\* \| `READY` \| Title of P2 \| `P3` \| — \| M \|/m);
    const doc = loadLadder(r.root);
    expect(validateLadder(doc.indexMd, doc.phases, null, doc.dirErrors).errors).toEqual([]);
  }, 30_000);

  it('scaffold canonicalizes --model deepseek-flash to DeepSeek 4.1 Flash with default Effort Max', () => {
    const r = setup();
    const res = ladder(r, 'scaffold', 'P3', 'DSH Worker Phase', '--after', 'P1', '--model', 'deepseek-flash');
    expect(res.status, res.stderr).toBe(0);
    const out = text(r);
    expect(out).toContain('| DeepSeek 4.1 Flash | `Normal` | `Max` |');
    expect(out).toContain('* **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` |');
    const doc = loadLadder(r.root);
    expect(validateLadder(doc.indexMd, doc.phases, null, doc.dirErrors).errors).toEqual([]);
  }, 30_000);

  it('scaffold defaults to internal release, accepts --release/--roadmap, and rejects invalid release args', () => {
    const r = setup();
    const def = ladder(r, 'scaffold', 'P3', 'Internal Work', '--after', 'P1');
    expect(def.status, def.stderr).toBe(0);
    expect(phaseText(r, 'P3')).toContain('* **Release:** internal');
    expect(phaseText(r, 'P3')).not.toContain('* **Roadmap:**');

    const pub = ladder(r, 'scaffold', 'P4', 'Public Feature', '--after', 'P3', '--release', 'v2.0', '--roadmap', 'Cool user feature');
    expect(pub.status, pub.stderr).toBe(0);
    expect(phaseText(r, 'P4')).toContain('* **Release:** v2.0');
    expect(phaseText(r, 'P4')).toContain('* **Roadmap:** Cool user feature');
    const doc = loadLadder(r.root);
    expect(validateLadder(doc.indexMd, doc.phases, null, doc.dirErrors).errors).toEqual([]);

    const badRel = ladder(r, 'scaffold', 'P5', 'Bad Rel', '--release', 'v9.9');
    expect(badRel.status).toBe(1);
    expect(badRel.stderr).toMatch(/Invalid --release "v9.9"/);

    const noRoadmap = ladder(r, 'scaffold', 'P6', 'No Roadmap', '--release', 'v2.1');
    expect(noRoadmap.status).toBe(1);
    expect(noRoadmap.stderr).toMatch(/requires a non-empty --roadmap/);
  }, 30_000);

  it('next skips an explicitly BLOCKED phase in favor of a genuinely READY one', () => {
    const md = dagFixture([
      { id: 'P1', status: 'DONE' },
      { id: 'P2', status: 'BLOCKED (P1)', up: '`P1`' },
      { id: 'P3', status: 'READY' },
    ]);
    repo = makeTmpRepo({ files: { ...splitFixtureFiles(md), ...CONTRACT_FILES } });
    const res = ladder(repo, 'next', '--no-clip');
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toContain('NEXT UNBLOCKED PHASE: P3');
  }, 30_000);

  it('done promotes a dependent, leaves unrelated and multi-blocker BLOCKED phases alone, and isolates writes', () => {
    const md = dagFixture([
      { id: 'P1', status: 'READY' },
      { id: 'P2', status: 'BLOCKED (P1)', up: '`P1`' },
      { id: 'P3', status: 'BLOCKED' },
      { id: 'P4', status: 'BLOCKED (P1, P5)', up: '`P1`' },
      { id: 'P5', status: 'READY' },
    ]);
    repo = makeTmpRepo({ files: { ...splitFixtureFiles(md), ...CONTRACT_FILES } });
    const p3Before = phaseText(repo, 'P3');
    const p4Before = phaseText(repo, 'P4');
    const p5Before = phaseText(repo, 'P5');
    const res = ladder(repo, 'done', 'P1');
    expect(res.status, res.stderr).toBe(0);
    const doc = loadLadder(repo.root);
    const statuses = Object.fromEntries(doc.phases.map((p) => [p.id, p.status]));
    expect(statuses).toEqual({
      P1: 'DONE',
      P2: 'READY',
      P3: 'BLOCKED',
      P4: 'BLOCKED (P1, P5)',
      P5: 'READY',
    });
    expect(validateLadder(doc.indexMd, doc.phases, null, doc.dirErrors).errors).toEqual([]);
    expect(phaseText(repo, 'P3')).toBe(p3Before);
    expect(phaseText(repo, 'P4')).toBe(p4Before);
    expect(phaseText(repo, 'P5')).toBe(p5Before);
  }, 30_000);

  it('debt add normalizes ID/owner, escapes pipes and newlines, defaults release, and list filters with JSON', () => {
    const r = setup({ debt: debtLedger([]) });
    expect(ladder(r, 'debt', 'add', 'debt-99', '--category', 'Harness', '--summary', 'a | b\nline2', '--owner', 'p2', '--verification', 'checked | ok').status).toBe(0);
    const known = readFileSync(join(r.root, 'docs/KNOWN-INCONSISTENCIES.md'), 'utf8');
    expect(known).toContain('| `DEBT-99` | Harness | a \\| b line2 | `P2` | `v2.0` | `OPEN` | checked \\| ok |');
    const list = ladder(r, 'debt', 'list', '--phase', 'p2', '--status', 'OPEN');
    expect(list.status, list.stderr).toBe(0);
    expect(list.stdout).toContain('DEBT-99 | OPEN | P2 | v2.0 | Harness — a \\| b line2');
    const json = ladder(r, 'debt', 'list', '--phase', 'P2', '--json');
    expect(json.status).toBe(0);
    const rows = JSON.parse(json.stdout) as DebtRow[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'DEBT-99', owner: 'P2', release: 'v2.0', status: 'OPEN' });
    expect(ladder(r, 'debt', 'list', '--status', 'CLOSED').stdout).toContain('No matching debt rows.');
  }, 60_000);

  it('debt add fails cleanly for absent ledger, invalid ID, duplicate, missing fields, unknown and DONE owners', () => {
    const missing = setup();
    const absent = ladder(missing, 'debt', 'add', 'DEBT-01', '--category', 'Harness', '--summary', 's', '--owner', 'P1', '--verification', 'v');
    expect(absent.status).toBe(1);
    expect(absent.stderr).toMatch(/docs\/KNOWN-INCONSISTENCIES\.md is missing/);

    const r = setup({ debt: debtLedger([debtRowLine('DEBT-01', 'P1')]) });
    expect(ladder(r, 'debt', 'add', 'BAD', '--category', 'c', '--summary', 's', '--owner', 'P1', '--verification', 'v').status).toBe(1);
    expect(ladder(r, 'debt', 'add', 'debt-01', '--category', 'c', '--summary', 's', '--owner', 'P1', '--verification', 'v').stderr).toMatch(/already exists/);
    expect(ladder(r, 'debt', 'add', 'DEBT-02', '--category', 'c', '--summary', 's', '--owner', 'P1').stderr).toMatch(/Missing required debt field/);
    expect(ladder(r, 'debt', 'add', 'DEBT-02', '--category', 'c', '--summary', 's', '--owner', 'P9', '--verification', 'v').stderr).toMatch(/Unknown Owning Phase/);

    const doneRepo = makeTmpRepo({
      files: {
        ...splitFixtureFiles(fixture('DONE')),
        'docs/KNOWN-INCONSISTENCIES.md': debtLedger([]),
        ...CONTRACT_FILES,
      },
    });
    repo = doneRepo;
    const doneOwner = ladder(doneRepo, 'debt', 'add', 'DEBT-02', '--category', 'c', '--summary', 's', '--owner', 'P2', '--verification', 'v');
    expect(doneOwner.status).toBe(1);
    expect(doneOwner.stderr).toMatch(/is DONE; debt must be owned by a non-DONE phase/);
  }, 60_000);

  it('debt close replaces only with --verification, preserves escaped cells, and refuses unknown/already CLOSED IDs', () => {
    const r = setup({
      debt: debtLedger([
        debtRowLine('DEBT-05', 'P2', 'OPEN', {
          summary: 'Summary with \\| pipe',
          verification: 'Keep `V1` \\| `V2` verbatim',
        }),
        debtRowLine('DEBT-06', 'P2', 'OPEN'),
      ]),
    });
    expect(ladder(r, 'debt', 'close', 'DEBT-99').status).toBe(1);
    expect(ladder(r, 'debt', 'close', 'DEBT-99').stderr).toMatch(/Unknown debt ID/);
    expect(ladder(r, 'debt', 'close', 'debt-05').status).toBe(0);
    let known = readFileSync(join(r.root, 'docs/KNOWN-INCONSISTENCIES.md'), 'utf8');
    expect(known).toContain('| `DEBT-05` | Harness | Summary with \\| pipe | `P2` | `v2.0` | `CLOSED` | Keep `V1` \\| `V2` verbatim |');
    expect(ladder(r, 'debt', 'close', 'DEBT-05').stderr).toMatch(/already CLOSED/);
    expect(ladder(r, 'debt', 'close', 'DEBT-06', '--verification', 'new | verification').status).toBe(0);
    known = readFileSync(join(r.root, 'docs/KNOWN-INCONSISTENCIES.md'), 'utf8');
    expect(known).toContain('| `DEBT-06` | Harness | Row DEBT-06 | `P2` | `v2.0` | `CLOSED` | new \\| verification |');
  }, 60_000);

  it('validate, debt-gate and debt subcommands fail closed on a missing §3 heading or 7-column header', () => {
    const missingHeading = setup({ debt: '# Known\n\n## 1. Resolved\n' });
    for (const args of [
      ['validate'],
      ['debt', 'list'],
      ['debt', 'add', 'DEBT-01', '--category', 'c', '--summary', 's', '--owner', 'P1', '--verification', 'v'],
      ['debt', 'close', 'DEBT-01'],
    ]) {
      const res = ladder(missingHeading, ...args);
      expect(res.status, args.join(' ')).toBe(1);
      expect(res.stderr, args.join(' ')).toMatch(/missing "## 3\. Structured Tech-Debt/);
    }
    const gate = ladder(missingHeading, 'debt-gate', 'P1');
    expect(gate.status).toBe(1);
    expect((JSON.parse(gate.stdout) as { failures: string[] }).failures[0]).toMatch(/missing "## 3\. Structured Tech-Debt/);

    const badHeader = setup({ debt: debtLedger([]).replace(DEBT_HEADER_LINES[0]!, '| Debt ID | Category | Summary | Owning Phase | Release | Status | Owner |') });
    const val = ladder(badHeader, 'validate');
    expect(val.status).toBe(1);
    expect(val.stderr).toMatch(/expected 7-column header/);
    expect(ladder(badHeader, 'debt', 'list').status).toBe(1);
    expect(ladder(badHeader, 'debt', 'close', 'DEBT-01').status).toBe(1);
    expect(ladder(badHeader, 'debt-gate', 'P1').status).toBe(1);
  }, 60_000);

  it('validate enforces §3 rows and skips debt checks when the file is absent', () => {
    expect(ladder(setup(), 'validate').status).toBe(0);
    const openOnDone = makeTmpRepo({
      files: {
        ...splitFixtureFiles(fixture('DONE')),
        'docs/KNOWN-INCONSISTENCIES.md': debtLedger([debtRowLine('DEBT-01', 'P2', 'OPEN')]),
        ...CONTRACT_FILES,
      },
    });
    repo = openOnDone;
    const refused = ladder(openOnDone, 'validate');
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/Status OPEN while Owning Phase `P2` is DONE/);

    const unknownOwner = setup({ debt: debtLedger([debtRowLine('DEBT-01', 'P9', 'OPEN')]) });
    const unknown = ladder(unknownOwner, 'validate');
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toMatch(/unknown Owning Phase `P9`/);

    const duplicate = setup({ debt: debtLedger([debtRowLine('DEBT-01', 'P1'), debtRowLine('DEBT-01', 'P1')]) });
    expect(ladder(duplicate, 'validate').stderr).toMatch(/duplicate debt ID/);
    const invalidStatus = setup({ debt: debtLedger([debtRowLine('DEBT-01', 'P1', 'MAYBE')]) });
    expect(ladder(invalidStatus, 'validate').stderr).toMatch(/invalid Status "MAYBE"/);
    const malformed = setup({ debt: debtLedger(['| `DEBT-01` | broken |']) });
    expect(ladder(malformed, 'validate').stderr).toMatch(/malformed row/);
  }, 60_000);

  it('debt-gate reports one failure per OPEN row owned by the phase and exits cleanly when empty or absent', () => {
    const r = setup({
      debt: debtLedger([
        debtRowLine('DEBT-01', 'P1', 'OPEN'),
        debtRowLine('DEBT-02', 'P2', 'OPEN'),
        debtRowLine('DEBT-03', 'P1', 'OPEN'),
        debtRowLine('DEBT-04', 'P1', 'CLOSED'),
      ]),
    });
    const gated = ladder(r, 'debt-gate', 'P1');
    expect(gated.status).toBe(1);
    const payload = JSON.parse(gated.stdout) as { open: DebtRow[]; failures: string[] };
    expect(payload.open.map((row) => row.id)).toEqual(['DEBT-01', 'DEBT-03']);
    expect(payload.failures).toHaveLength(2);
    expect(payload.failures.join('\n')).toContain('DEBT-01');
    expect(payload.failures.join('\n')).toContain('DEBT-03');
    const clean = ladder(r, 'debt-gate', 'P9');
    expect(clean.status).toBe(0);
    expect(JSON.parse(clean.stdout)).toEqual({ open: [], failures: [] });
    const absent = ladder(setup(), 'debt-gate', 'P1');
    expect(absent.status).toBe(0);
    expect(JSON.parse(absent.stdout)).toEqual({ open: [], failures: [] });
  }, 60_000);

  it('done, status-set DONE and mark as DONE refuse while OPEN debt is owned by the phase', () => {
    const r = setup({ debt: debtLedger([debtRowLine('DEBT-01', 'P2', 'OPEN')]) });
    const before = text(r);
    for (const args of [['done', 'P2'], ['status-set', 'P2', 'DONE'], ['mark', 'P2', 'as', 'DONE']]) {
      const res = ladder(r, ...args);
      expect(res.status, args.join(' ')).toBe(1);
      expect(res.stderr, args.join(' ')).toMatch(/open tech-debt gate failed/);
      expect(res.stderr, args.join(' ')).toContain('DEBT-01');
    }
    expect(text(r)).toBe(before);
    expect(ladder(r, 'debt', 'close', 'DEBT-01').status).toBe(0);
    const done = ladder(r, 'done', 'P2');
    expect(done.status, done.stderr).toBe(0);
    expect(parseLadder(text(r)).find((p) => p.id === 'P2')!.status).toBe('DONE');
  }, 120_000);

  it('export-slice, handoff, brief and next inject OPEN debt owned by the phase', () => {
    const r = setup({ debt: debtLedger([debtRowLine('DEBT-01', 'P1', 'OPEN'), debtRowLine('DEBT-02', 'P2', 'OPEN')]) });
    const slice = ladder(r, 'export-slice', 'P1', '--no-clip');
    expect(slice.status, slice.stderr).toBe(0);
    const sliceText = readFileSync(join(r.root, sliceRelPath('P1')), 'utf8');
    expect(sliceText).toContain('## Open Tech-Debt & Harness Items (Owned by P1)');
    expect(sliceText).toContain('* **`DEBT-01` (Harness, `v2.0`):** Row DEBT-01 *(Verification: Verify DEBT-01)*');
    expect(sliceText).not.toContain('Owned by P2');

    expect(ladder(r, 'note', 'P1', 'Code-fit pass 2026-12-19: checked.').status).toBe(0);
    const handoff = ladder(r, 'handoff', 'P1', '--no-clip');
    expect(handoff.status, handoff.stderr).toBe(0);
    expect(readFileSync(join(r.root, handoffRelPath('P1')), 'utf8')).toContain('## Open Tech-Debt & Harness Items (Owned by P1)');

    const brief = ladder(r, 'brief', 'P2', '--no-clip');
    expect(brief.status, brief.stderr).toBe(0);
    expect(brief.stdout).toContain('## Open Tech-Debt & Harness Items (Owned by P2)');
    expect(brief.stdout).not.toContain('Owned by P1');

    const next = ladder(r, 'next', '--no-clip');
    expect(next.status, next.stderr).toBe(0);
    expect(next.stdout).toContain('## Open Tech-Debt & Harness Items (Owned by P1)');
  }, 60_000);

  it('rejects invalid phase IDs (path traversal) in both scaffold and saveLadder', () => {
    const r = setup();
    for (const badId of ['../evil', 'a/b', 'P1..P2', '.hidden']) {
      const res = ladder(r, 'scaffold', badId, 'Bad');
      expect(res.status, badId).toBe(1);
      expect(res.stderr, badId).toMatch(/Invalid phase ID/);
      expect(() => saveLadder(r.root, null, new Map([[badId, '## Phase\n']]))).toThrow(/Invalid phase ID/);
    }
    expect(() => saveLadder(r.root, null, new Map([['P1', 'a'], ['p1', 'b']]))).toThrow(/collision/i);
  }, 60_000);

  it('loadLadder records directory errors without throwing ENOENT and blocks mutating commands', () => {
    const missing = mkdtempSync(join(tmpdir(), 'ec-missing-ladder-'));
    try {
      const doc = loadLadder(missing);
      expect(doc.phases).toEqual([]);
      expect(doc.dirErrors.join('\n')).toMatch(/Missing ladder index file/);
      expect(doc.dirErrors.join('\n')).toMatch(/Missing ladder phases directory/);
    } finally {
      rmSync(missing, { recursive: true, force: true });
    }

    const r = setup();
    r.write(`${LADDER_PHASES_REL}/ORPHAN.md`, `${phaseBlock('ORPHAN', 'READY', ['Entry.'])}\n`);
    const orphanDoc = loadLadder(r.root);
    expect(orphanDoc.dirErrors.join('\n')).toMatch(/Orphan phase file.*ORPHAN\.md/);
    expect(orphanDoc.phases.some((p) => p.id === 'ORPHAN')).toBe(false);
    const val = ladder(r, 'validate');
    expect(val.status).toBe(1);
    expect(val.stderr).toMatch(/Orphan phase file/);
    const refused = ladder(r, 'note', 'P1', 'should fail');
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/Refusing to modify docs\/ladder/);
    expect(phaseText(r, 'P1')).not.toContain('should fail');

    // Missing file for a Matrix row
    rmSync(join(r.root, `${LADDER_PHASES_REL}/ORPHAN.md`));
    rmSync(join(r.root, `${LADDER_PHASES_REL}/P2.md`));
    const missingDoc = loadLadder(r.root);
    expect(missingDoc.dirErrors.join('\n')).toMatch(/missing phase file.*P2\.md/);
    expect(missingDoc.phases.map((p) => p.id)).toEqual(['P1']);

    // Filename vs header ID mismatch
    r.write(`${LADDER_PHASES_REL}/P2.md`, `${phaseBlock('P9', 'READY', ['Entry.'])}\n`);
    const mismatchDoc = loadLadder(r.root);
    expect(mismatchDoc.dirErrors.join('\n')).toMatch(/filename\/header ID mismatch/);
    expect(mismatchDoc.phases.map((p) => p.id)).toEqual(['P1']);

    // Multi-block phase file
    r.write(`${LADDER_PHASES_REL}/P2.md`, `${phaseBlock('P2', 'READY', ['A'])}\n\n---\n\n${phaseBlock('P3', 'READY', ['B'])}\n`);
    const multiDoc = loadLadder(r.root);
    expect(multiDoc.dirErrors.join('\n')).toMatch(/must contain exactly 1 phase block \(found 2\)/);
    expect(multiDoc.phases.map((p) => p.id)).toEqual(['P1']);

    // Case-insensitive filename collision
    r.write(`${LADDER_PHASES_REL}/P2.md`, `${phaseBlock('P2', 'READY', ['A'])}\n`);
    writeFileSync(join(r.root, `${LADDER_PHASES_REL}/p2.md`), `${phaseBlock('p2', 'READY', ['B'])}\n`, 'utf8');
    const colDoc = loadLadder(r.root);
    expect(colDoc.dirErrors.join('\n')).toMatch(/Case-insensitive filename collision/);
    expect(colDoc.phases.map((p) => p.id)).toEqual(['P1']);
  }, 60_000);

  it('scaffold validates atomically before touching disk when dirErrors or collisions exist', () => {
    const r = setup();
    r.write(`${LADDER_PHASES_REL}/ORPHAN.md`, `${phaseBlock('ORPHAN', 'READY', ['Entry.'])}\n`);
    const indexBefore = indexText(r);
    const p1Before = phaseText(r, 'P1');
    const res = ladder(r, 'scaffold', 'P3', 'Should Not Write', '--after', 'P1');
    expect(res.status).toBe(1);
    expect(indexText(r)).toBe(indexBefore);
    expect(phaseText(r, 'P1')).toBe(p1Before);
    expect(existsSync(join(r.root, `${LADDER_PHASES_REL}/P3.md`))).toBe(false);
  }, 60_000);

  it('generateElephantPack includes docs/ladder/INDEX.md and open/target phase files across full, delta, and --only', () => {
    const r = setup();
    const prevCwd = process.cwd();
    const md = dagFixture([
      { id: 'P1', status: 'DONE' },
      { id: 'P2', status: 'READY' },
    ]);
    for (const [rel, body] of Object.entries(splitFixtureFiles(md))) {
      r.write(rel, body);
    }
    r.write('AGENTS.md', '# Agents\n');
    r.write(roleContractRelPath('elephant'), '# Elephant Contract\n');
    r.write('docs/UI-UX-SPEC.md', '# Spec\n');
    r.write('src/sim/a.ts', 'export const a = 1;\n');
    r.write('index.html', '<!doctype html>\n');
    process.chdir(r.root);
    try {
      const pack = generateElephantPack({
        phaseId: 'P1',
        explicitFiles: [],
        includeSpec: true,
        clip: false,
        mode: 'full',
        onlyPrefixes: ['src/sim'],
        excludePrefixes: [],
        includeTests: false,
        includeScripts: false,
      });
      expect(pack.includedFiles).toContain(LADDER_INDEX_REL);
      expect(pack.includedFiles).toContain(`${LADDER_PHASES_REL}/P1.md`);
      expect(pack.includedFiles).toContain(`${LADDER_PHASES_REL}/P2.md`);
      expect(pack.deltaIncludedFiles).toContain(LADDER_INDEX_REL);
      expect(pack.deltaIncludedFiles).toContain(`${LADDER_PHASES_REL}/P1.md`);
      const fullContent = readFileSync(pack.fullArchivePath, 'utf8');
      expect(fullContent).toContain('docs/ladder/INDEX.md');
      expect(fullContent).toContain('docs/ladder/phases/P1.md');
      const deltaContent = readFileSync(pack.deltaArchivePath, 'utf8');
      expect(deltaContent).toContain('docs/ladder/INDEX.md');
      expect(deltaContent).toContain('docs/ladder/phases/P1.md');
    } finally {
      process.chdir(prevCwd);
    }
  }, 60_000);

  it('parsePackCommand preserves hyphenated phase IDs while excluding CLI flags', () => {
    expect(parsePackCommand(['pack', 'elephant', 'phase', 'TOOLS-7', '--no-clip'])).toEqual({
      phaseId: 'TOOLS-7',
      extraFlags: [],
    });
    expect(parsePackCommand(['pack', 'for', 'elephant', 'phase', '6A-R', '--diff-only', '--no-clip'])).toEqual({
      phaseId: '6A-R',
      extraFlags: ['--diff-only'],
    });
    expect(parsePackCommand(['checkpoint', 'GPU-ONLY-4A', '--smart'])).toEqual({
      phaseId: 'GPU-ONLY-4A',
      extraFlags: ['--smart'],
    });
    expect(parsePackCommand(['pack', 'elephant', '--diff-only', '--no-clip'])).toEqual({
      phaseId: undefined,
      extraFlags: ['--diff-only'],
    });
    expect(parsePackCommand(['checkpoint'])).toEqual({
      phaseId: undefined,
      extraFlags: [],
    });
    expect(parsePackCommand(['status'])).toBeNull();
  });

  it('A1–A5: cold-start slice stripping, Release hygiene, appendix caps, expanded debt rendering, Roadmap redaction lint, and Mutation Regression lint', () => {
    // 1. A5 Roadmap redaction lint catches two consecutive dirty non-internal phases (no stateful lastIndex skip)
    const dirtyBlocks = [
      phaseBlock('R1', 'READY', ['Entry.'], '—', '—', 'v2.0', 'Uses goldfish review for TOOLS-3'),
      phaseBlock('R2', 'READY', ['Entry.'], '—', '—', 'v2.1', 'Fixes DEBT-18 and PHYS-4B drift'),
      phaseBlock('R3', 'READY', ['Entry.'], '—', '—', 'internal', 'Internal goldfish TOOLS-3 allowed'),
    ];
    const dirtyIndex = [
      '# Ladder',
      '## Master Execution Matrix',
      '| Order | Phase | Status | Title | Up | Down | Model | Mode | Effort |',
      '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
      '| **1** | **`R1`** | `READY` | Title R1 | — | — | M | `Normal` | `Low` |',
      '| **2** | **`R2`** | `READY` | Title R2 | — | — | M | `Normal` | `Low` |',
      '| **3** | **`R3`** | `READY` | Title R3 | — | — | M | `Normal` | `Low` |',
      '',
    ].join('\n');
    const dirtyPhases = parseLadder(dirtyBlocks.join('\n\n'));
    const valRes = validateLadder(dirtyIndex, dirtyPhases);
    expect(valRes.valid).toBe(false);
    expect(valRes.errors.some((e) => e.includes('Phase R1:') && e.includes('internal token'))).toBe(true);
    expect(valRes.errors.some((e) => e.includes('Phase R1:') && e.includes('internal phase ID'))).toBe(true);
    expect(valRes.errors.some((e) => e.includes('Phase R2:') && e.includes('internal token'))).toBe(true);
    expect(valRes.errors.some((e) => e.includes('Phase R2:') && e.includes('internal phase ID'))).toBe(true);
    expect(valRes.errors.some((e) => e.includes('Phase R3:'))).toBe(false);
    expect(PUBLIC_TOKEN_REDACTION_TEST.flags).toBe('i');
    expect(new RegExp(PUBLIC_TOKEN_REDACTION_SOURCE, 'gi').test('goldfish')).toBe(true);
    expect(INTERNAL_PHASE_ID_PATTERN.test('PHYS-4B')).toBe(true);

    // 2. A2 cold-start stripping: Code-fit pass + Code-fit delta stripped in cold mode while hasCodeFitPass requires Code-fit pass only, and ### Design Rationale stripped
    const withRationaleAndNotes = [
      '## Phase `C1`: Cold Test',
      '',
      '* **Phase ID:** `C1`',
      '* **Status:** READY',
      '* **Release:** v2.0',
      '* **Roadmap:** Public feature summary',
      '* **Depends On (Upstream):** —',
      '* **Depended On By (Downstream):** `C2`',
      '* **Functional Description:**',
      '  * Normative contract for `src/sim/a.ts` and `DEBT-10`.',
      '',
      '  ### Design Rationale',
      '  * Why we chose design X over Y.',
      '* **Architectural / Design Description:**',
      '  * Module hook in `src/sim/a.ts`.',
      '',
      '  ### Design Rationale',
      '  * Architectural rationale details.',
      '* **Prompt Metadata:**',
      '  * **Model:** `M` | **Mode:** `Normal` | **Effort:** `Low` | **Budget:** `< 10 tasks`',
      '* **Prompt for the Implementation Agent:**',
      '  ```markdown',
      '  Edit `src/sim/a.ts` and `tests/sim/a.test.ts`.',
      '  ```',
      '* **Missing Information / TODOs:**',
      '  * **Mutation Regression:** none',
      '  * **[Handoff Note]:** Code-fit pass 2026-12-30: checked `src/sim/a.ts`.',
      '  * **[Handoff Note]:** Code-fit delta 2026-12-30: re-checked lines.',
      '  * **[Handoff Note]:** Operational binding note stays.',
    ].join('\n');
    const c1 = parseLadder(withRationaleAndNotes)[0]!;
    expect(hasCodeFitPass(c1)).toBe(true);
    expect(c1.mutationRegressionExplicitNone).toBe(true);
    const deltaOnly = parseLadder(withRationaleAndNotes.replace('Code-fit pass 2026-12-30: checked `src/sim/a.ts`.', 'Operational note.'))[0]!;
    expect(hasCodeFitPass(deltaOnly)).toBe(false);

    const fullSlice = formatSliceEnvelope(c1, [c1], [], { cold: false });
    const coldSlice = formatSliceEnvelope(c1, [c1], [], { cold: true });
    expect(fullSlice).toContain('- **Release:** v2.0');
    expect(fullSlice).toContain('Code-fit pass 2026-12-30');
    expect(fullSlice).toContain('Code-fit delta 2026-12-30');
    expect(fullSlice).toContain('### Design Rationale');
    expect(coldSlice).not.toContain('Code-fit pass');
    expect(coldSlice).not.toContain('Code-fit delta');
    expect(coldSlice).not.toContain('### Design Rationale');
    expect(coldSlice).toContain('Operational binding note stays.');
    expect(coldSlice).toContain('Normative contract for `src/sim/a.ts`');
    expect(formatGoldfishPrompt(GOLDFISH_RULE, c1)).toContain(coldSliceRelPath('C1'));

    // 3. A3 wrapping + appendix + A4 cited debt caps + A5 mutationRegression lint + A1 release hygiene in temp repo
    const wrapped = wrapContinuationLines('x '.repeat(80).trim(), 110);
    expect(wrapped.split('\n').every((l) => l.length <= 110)).toBe(true);
    expect(wrapped).toContain('\n  ↳ ');

    const manyDebtRows: DebtRow[] = Array.from({ length: 14 }, (_, idx) => ({
      id: `DEBT-${idx + 10}`,
      category: 'Harness',
      summary: `Row touching src/sim/a.ts ${'detail '.repeat(15)}`,
      owner: idx === 0 ? 'C2' : 'C1',
      release: 'v2.0',
      status: idx === 0 ? 'OPEN' : 'CLOSED',
      verification: 'npm test',
    }));
    const citedDebt = formatCitedDebtSections(c1, manyDebtRows);
    expect(citedDebt).toContain('### Active Upstream Tech-Debt Preconditions (Other Owners)');
    expect(citedDebt).toContain('Owner: `C2`');
    expect(citedDebt).not.toContain('Owned by C2');
    expect(citedDebt).toContain('### Cited & File-Matched §3 Ledger Rows');
    expect(citedDebt).toContain('… (+');
    expect(citedDebt).toContain('more in docs/KNOWN-INCONSISTENCIES.md)');

    const files: Record<string, string> = {
      ...CONTRACT_FILES,
      'LICENSE': 'AGPL\n',
      'scripts/audit-release.mjs': 'console.log(JSON.stringify({ ok: false, findings: [{ code: "SPDX" }, { code: "PII" }, { code: "SPDX" }, { code: "CLA" }, { code: "EXTRA" }] }));\n',
      'src/sim/a.ts': '/**\n * @module src/sim/a.ts — Test module.\n * @scope Owns a.\n * @invariants\n * - ' + 'long invariant '.repeat(25) + '\n */\nexport const a = 1;\n',
      'src/sim/b.ts': 'import { a } from "./a.js";\nexport const b = a + 1;\n',
      'tests/sim/a.test.ts': 'import { a } from "../../src/sim/a.js";\nexport const t = a;\n',
      'docs/audits/UP1-mutants.json': JSON.stringify({ mutants: [{ id: 'M1', targetFile: 'src/sim/b.ts', targetTest: 'tests/sim/b.test.ts', description: 'b mutant', originalSnippet: 'a + 1', mutatedSnippet: 'a - 1' }] }),
      'docs/generated/WGSL-INDEX.md': '## `WGSL_A` — `src/sim/a.ts:1`\n- Included by: `WGSL_B`\n## `WGSL_B` — `src/sim/b.ts:1`\n',
      [LADDER_INDEX_REL]: [
        '# Ladder',
        '## Master Execution Matrix',
        '| Order | Phase | Status | Title | Up | Down | Model | Mode | Effort |',
        '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
        '| **1** | **`C1`** | `READY` | Cold Test | — | `C2` | M | `Normal` | `Low` |',
        '| **2** | **`C2`** | `BLOCKED` | Downstream | `C1` | — | M | `Normal` | `Low` |',
        '',
      ].join('\n'),
      [`${LADDER_PHASES_REL}/C1.md`]: `${withRationaleAndNotes.replace('* **Mutation Regression:** none', '* **Checkpoint `C1-1`:** ok.')}\n`,
      [`${LADDER_PHASES_REL}/C2.md`]: `${phaseBlock('C2', 'BLOCKED (C1)', ['Entry.'], '`C1`', '—', 'internal')}\n`,
    };
    const r = makeTmpRepo({ files, gitignore: 'node_modules\n' });
    repo = r;
    const doc = loadLadder(r.root);
    const pC1 = doc.phases[0]!;
    // 1-hop reverse importer `src/sim/b.ts` is covered by UP1-mutants.json!
    const warnings = lintMutationRegression(pC1, doc.phases, r.root);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('UP1');
    expect(lintMutationRegression({ ...pC1, mutationRegressionExplicitNone: true }, doc.phases, r.root)).toEqual([]);
    expect(computePromotedOnDone(pC1, doc.phases)).toEqual(['C2']);

    const appendix = extractCodeFitAppendix(pC1, doc.phases, r.root);
    expect(appendix).toContain('## Auto-Extracted Code-Fit & Blast-Radius Context');
    expect(appendix).toContain('`src/sim/b.ts` [uncited]');
    expect(appendix).toContain('Downstream phases promoted to `READY` by `done C1`: `C2`');
    expect(appendix).toContain('0 touched regression mutants');
    expect(Buffer.byteLength(appendix, 'utf8')).toBeLessThanOrEqual(16_000);

    const exp = ladder(r, 'export-slice', 'C1', '--no-clip');
    expect(exp.status, exp.stderr).toBe(0);
    expect(exp.stderr).toContain('⚠');
    expect(exp.stderr).toContain('UP1');
    const diskFull = readFileSync(join(r.root, sliceRelPath('C1')), 'utf8');
    const diskCold = readFileSync(join(r.root, coldSliceRelPath('C1')), 'utf8');
    expect(diskFull).toContain('- **Release Hygiene (stage-c):** 5 finding(s) (SPDX, PII, CLA)');
    expect(diskFull).toContain('## Auto-Extracted Code-Fit & Blast-Radius Context');
    expect(diskCold).not.toContain('Code-fit pass');
    expect(diskCold).not.toContain('### Design Rationale');
    expect(diskCold).toContain('## Auto-Extracted Code-Fit & Blast-Radius Context');
  }, 60_000);
});
