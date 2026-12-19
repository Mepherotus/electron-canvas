/**
 * @module tests/scripts/ladder-cli.test.ts — Regression tests for TODO parsing, note ordering, literal text handling and status validation in `scripts/ladder.ts`.
 * @scope Unit-tests `parseLadder`, `formatBriefEnvelope` and `validateLadder` on a fixture ladder and on the real ladder (read-only); runs the real CLI in disposable repositories to check `note`, `status-set` and `scaffold` output.
 * @anti-scope Must never edit this repository's `docs/IMPLEMENTATION-LADDER.md`; CLI cases run on a fixture in a temp repo.
 * @invariants
 * - THE tests SHALL fail if any `[Handoff Note]` of the real ladder is missing from its phase's brief.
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
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ALLOWED_EFFORTS,
  canonicalizeMetadataModel,
  checkHandoff,
  formatBriefEnvelope,
  formatGoldfishPrompt,
  formatHandoff,
  formatPromptEnvelope,
  formatSliceEnvelope,
  formatWorkerCloseout,
  goldfishPromptRelPath,
  handoffFingerprint,
  handoffRelPath,
  loadGoldfishContract,
  loadWorkerContract,
  noteGrowthWarning,
  parseLadder,
  roleContractRelPath,
  sliceRelPath,
  validateLadder,
} from '../../scripts/ladder.js';
import { REPO_ROOT, childEnv, makeTmpRepo, type TmpRepo } from './helpers/tmpRepo.js';

const phaseBlock = (id: string, status: string, todos: string[], up = '—', down = '—'): string =>
  [
    `## Phase \`${id}\`: Title of ${id}`,
    '',
    `* **Phase ID:** \`${id}\``,
    `* **Status:** ${status}`,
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

const fixture = (statusP2 = 'READY', extraTodo: string[] = []): string =>
  [
    '# Ladder',
    '',
    '## Master Execution Matrix',
    '',
    '| Order | Phase | Status | Title | Up | Down | Model | Mode | Effort |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    '| **1** | **`P1`** | `READY` | Title of P1 | — | — | M | `Normal` | `Low` |',
    '| **2** | **`P2`** | `READY` | Title of P2 | — | — | M | `Normal` | `Low` |',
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
        `| **${i + 1}** | **\`${p.id}\`** | \`READY\` | Title | ${p.rowUp ?? p.up ?? '—'} | ${p.rowDown ?? p.down ?? '—'} | M | \`Normal\` | \`Low\` |`,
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

  it('keeps every handoff note of the real ladder in its brief', () => {
    const md = readFileSync(join(REPO_ROOT, 'docs/IMPLEMENTATION-LADDER.md'), 'utf8');
    const phases = parseLadder(md);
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
    expect(prompt).toContain('Do not open `docs/IMPLEMENTATION-LADDER.md`');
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
    const md = readFileSync(join(REPO_ROOT, 'docs/IMPLEMENTATION-LADDER.md'), 'utf8');
    for (const phase of parseLadder(md)) {
      if (phase.status.startsWith('DONE')) continue;
      expect(phase.prompt, phase.id).not.toContain('Read `docs/IMPLEMENTATION-LADDER.md`');
      expect(phase.prompt, phase.id).not.toContain('top of `docs/IMPLEMENTATION-LADDER.md`');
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
});

describe('validateLadder matrix drift', () => {
  const errors = (md: string): string[] => validateLadder(md, parseLadder(md)).errors;
  const P1: DagPhase = { id: 'P1', down: '`P2`' };

  it('accepts the real ladder', () => {
    const md = readFileSync(join(REPO_ROOT, 'docs/IMPLEMENTATION-LADDER.md'), 'utf8');
    expect(errors(md)).toEqual([]);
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

describe('ladder CLI writes', () => {
  let repo: TmpRepo | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
  });
  const setup = (): TmpRepo => {
    repo = makeTmpRepo({ files: { 'docs/IMPLEMENTATION-LADDER.md': fixture(), ...CONTRACT_FILES } });
    return repo;
  };
  const ladder = (r: TmpRepo, ...args: string[]) =>
    spawnSync(process.execPath, [join(REPO_ROOT, 'node_modules/tsx/dist/cli.mjs'), join(REPO_ROOT, 'scripts/ladder.ts'), ...args], {
      cwd: r.root,
      env: childEnv(),
      encoding: 'utf8',
      timeout: 60_000,
    });
  const text = (r: TmpRepo): string => readFileSync(join(r.root, 'docs/IMPLEMENTATION-LADDER.md'), 'utf8');

  it('note appends after the last entry and keeps the block separator', () => {
    const r = setup();
    expect(ladder(r, 'note', 'P1', 'second').status).toBe(0);
    expect(ladder(r, 'note', 'P1', 'third').status).toBe(0);
    expect(text(r)).toBe(
      fixture().replace(`${OLD_NOTE}\n`, () => `${OLD_NOTE}\n  * **[Handoff Note]:** second\n  * **[Handoff Note]:** third\n`),
    );
  }, 60_000);

  it('note appends to the last phase at the end of the file', () => {
    const r = setup();
    expect(ladder(r, 'note', 'P2', 'tail').status).toBe(0);
    expect(text(r).trimEnd().endsWith('only entry.\n  * **[Handoff Note]:** tail')).toBe(true);
  }, 30_000);

  it.each(['cost $& here', "quote $' here", 'tick $` here', 'double $$ here'])('note keeps %s literal', (note) => {
    const r = setup();
    expect(ladder(r, 'note', 'P1', note).status).toBe(0);
    expect(text(r)).toBe(fixture().replace(`${OLD_NOTE}\n`, () => `${OLD_NOTE}\n  * **[Handoff Note]:** ${note}\n`));
  }, 30_000);

  it('start refuses a missing or stale handoff and accepts a current one', () => {
    const r = setup();
    const missing = ladder(r, 'start', 'P1');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toMatch(/Refusing to start Phase P1: .* is missing/);
    expect(text(r)).toBe(fixture());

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
    rmSync(join(r.root, 'docs/IMPLEMENTATION-LADDER.md'));
    for (const flag of ['--help', '-h']) {
      const res = ladder(r, flag);
      expect(res.status, res.stderr).toBe(0);
      for (const key of ['export-slice <ID>', 'handoff <ID>', 'scaffold <ID>', 'status-set <ID>', '--no-clip']) expect(res.stdout).toContain(key);
    }
  }, 60_000);

  it('done names a promoted phase that still needs its code-fit pass', () => {
    repo = makeTmpRepo({ files: { 'docs/IMPLEMENTATION-LADDER.md': fixture('BLOCKED (P1)'), ...CONTRACT_FILES } });
    const done = ladder(repo, 'done', 'P1');
    expect(done.status, done.stderr).toBe(0);
    expect(done.stdout).toMatch(/Phase P2 needs its code-fit pass/);
  }, 30_000);

  it('status-set keeps a free-text reason literal', () => {
    const r = setup();
    expect(ladder(r, 'status-set', 'P1', "BLOCKED (waiting on $' and $&)").status).toBe(0);
    expect(text(r)).toBe(
      fixture()
        .replace('* **Status:** READY', () => "* **Status:** BLOCKED (waiting on $' and $&)")
        .replace('`READY`', () => '`BLOCKED`'),
    );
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
    expect(validateLadder(out, parseLadder(out)).errors).toEqual([]);
  }, 30_000);

  it('scaffold canonicalizes --model deepseek-flash to DeepSeek 4.1 Flash with default Effort Max', () => {
    const r = setup();
    const res = ladder(r, 'scaffold', 'P3', 'DSH Worker Phase', '--after', 'P1', '--model', 'deepseek-flash');
    expect(res.status, res.stderr).toBe(0);
    const out = text(r);
    expect(out).toContain('| DeepSeek 4.1 Flash | `Normal` | `Max` |');
    expect(out).toContain('* **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` |');
    expect(validateLadder(out, parseLadder(out)).errors).toEqual([]);
  }, 30_000);
});
