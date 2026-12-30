/**
 * @module tests/scripts/roadmap.test.ts — Synthetic-fixture and live-ladder tests for the public roadmap generator (`scripts/roadmap.ts`).
 * @scope Verifies deterministic rendering, `--check` drift detection, marker injection, milestone target parsing, Mermaid grammar and `<= 15` node-box overflow folding, fail-closed validation, zero direct `child_process`/`git` imports, and live redaction/phase-ID invariants.
 * @anti-scope Must never mutate this repository's `docs/ladder/`, `docs/ROADMAP.md`, or `README.md`.
 * @invariants
 * - THE tests SHALL fail if `docs/ROADMAP.md` or the injected `README.md` marker block leaks any internal phase ID, internal row, or blocklisted workflow token.
 * - THE tests SHALL fail if `scripts/roadmap.ts` directly imports `child_process` or `git`.
 * - THE tests SHALL fail if `renderMermaidRoadmap` exceeds `maxBoxes` or emits invalid `flowchart TD` line grammar.
 * @see ../../scripts/roadmap.ts
 */

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LADDER_INDEX_REL, LADDER_PHASES_REL, loadLadder, type LadderDocument, type PhaseNode } from '../../scripts/ladder.js';
import {
  MAX_README_MERMAID_BOXES,
  PUBLIC_RELEASES,
  README_REL,
  ROADMAP_DOC_REL,
  ROADMAP_END_MARKER,
  ROADMAP_START_MARKER,
  escapeMermaidLabel,
  injectReadmeRoadmap,
  normalizePublicStatus,
  parseMilestoneTargets,
  renderMermaidRoadmap,
  renderReadmeRoadmapBlock,
  renderRoadmapDoc,
  runRoadmap,
} from '../../scripts/roadmap.js';
import { REPO_ROOT, childEnv, makeTmpRepo, type TmpRepo } from './helpers/tmpRepo.js';

const REDACTION_REGEX =
  /\b(goldfish|elephant|worker|dsh|agy|claude|gemini|deepseek|argon|neon|carbon|helium|quota|budget|mutant|mutation|debt-\d+|fric-\d+|llvmpipe|dawn|rtx|flock|handoff|code-fit)\b|\.agent\/tmp|\/home\/|c:\\/i;

const STATIC_INTERNAL_PREFIX_REGEX =
  /(?<![A-Za-z0-9._-])(?:PHYS-\d+[A-Z0-9]*|HOTFIX-\d+|GPU-ONLY-\d+[A-Z]*|TOOLS-\d+|PERF-\d+|DOCS-\d+|PARITY-\d+|VER-5F|FIX-5F|CI-\d+|REL-\d+|UX-\d+|UI-\d+)(?![A-Za-z0-9._-])/i;

function makePhase(overrides: Partial<PhaseNode> & { id: string }): PhaseNode {
  return {
    declaredId: overrides.id,
    title: `Title ${overrides.id}`,
    status: 'READY',
    release: 'v2.0',
    roadmap: `Public summary for ${overrides.id}`,
    dependsOn: '—',
    dependedOnBy: '—',
    functionalDesc: 'desc',
    architecturalDesc: 'arch',
    modelMeta: 'meta',
    todos: 'todo',
    mutationRegression: [],
    mutationRegressionExplicitNone: false,
    goldfishFocus: '',
    prompt: 'prompt',
    rawBlock: '',
    hasStatusField: true,
    hasDependsOnField: true,
    hasDependedOnByField: true,
    ...overrides,
  };
}

function validateMermaidGrammar(mermaid: string): { nodeCount: number; subgraphCount: number; edgeCount: number } {
  const lines = mermaid.split('\n');
  expect(lines[0]).toBe('flowchart TD');

  const classDefs = new Set<string>();
  const declaredSubgraphs = new Set<string>();
  const edges: Array<[string, string]> = [];
  let depth = 0;
  let nodeCount = 0;

  for (const line of lines.slice(1)) {
    const classDefMatch = line.match(/^  classDef (done|in_progress|planned) /);
    if (classDefMatch) {
      classDefs.add(classDefMatch[1]!);
      continue;
    }
    const subMatch = line.match(/^  subgraph ([a-z0-9_]+)\["[^"\[\]<>;#]*"\]$/);
    if (subMatch) {
      declaredSubgraphs.add(subMatch[1]!);
      depth++;
      continue;
    }
    if (line === '  end') {
      depth--;
      expect(depth).toBeGreaterThanOrEqual(0);
      continue;
    }
    if (depth === 1) {
      expect(line, `invalid node line: ${line}`).toMatch(
        /^\s+[a-z0-9_]+\["[^"\[\]<>;#]*"\]:::(done|in_progress|planned)$/,
      );
      nodeCount++;
      continue;
    }
    const edgeMatch = line.match(/^  ([a-z0-9_]+) --> ([a-z0-9_]+)$/);
    expect(edgeMatch, `unexpected mermaid line: ${line}`).not.toBeNull();
    edges.push([edgeMatch![1]!, edgeMatch![2]!]);
  }

  expect(depth).toBe(0);
  expect(classDefs).toEqual(new Set(['done', 'in_progress', 'planned']));
  for (const [from, to] of edges) {
    expect(declaredSubgraphs.has(from), `edge source missing: ${from}`).toBe(true);
    expect(declaredSubgraphs.has(to), `edge target missing: ${to}`).toBe(true);
  }
  return { nodeCount, subgraphCount: declaredSubgraphs.size, edgeCount: edges.length };
}

function phaseMarkdown(p: { id: string; status: string; release?: string; roadmap?: string }): string {
  return [
    `## Phase \`${p.id}\`: Title ${p.id}`,
    '',
    `* **Phase ID:** \`${p.id}\``,
    `* **Status:** ${p.status}`,
    ...(p.release !== undefined ? [`* **Release:** ${p.release}`] : []),
    ...(p.roadmap !== undefined ? [`* **Roadmap:** ${p.roadmap}`] : []),
    '* **Depends On (Upstream):** —',
    '* **Depended On By (Downstream):** —',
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
    `  * **Checkpoint \`${p.id}-1\`:** note.`,
    '',
  ].join('\n');
}

function fixtureFiles(options: {
  targets?: boolean;
  includeV21Target?: boolean;
  readme?: string;
  phases?: Array<{ id: string; status: string; release?: string; roadmap?: string }>;
} = {}): Record<string, string> {
  const phases = options.phases ?? [
    { id: 'A1', status: 'DONE', release: 'v2.0', roadmap: 'First completed feature' },
    { id: 'A2', status: 'IN_PROGRESS', release: 'v2.0', roadmap: 'Active feature with | pipe' },
    { id: 'B1', status: 'BLOCKED (A2)', release: 'v2.1', roadmap: 'Future milestone item' },
    { id: 'I1', status: 'DONE', release: 'internal' },
    { id: 'I2', status: 'READY', release: 'internal' },
  ];
  const targetBlock =
    options.targets === false
      ? ''
      : [
          '## Milestone Targets',
          '',
          '| Milestone | Target (estimate, updated 2026-12-23) | Notes |',
          '| :--- | :--- | :--- |',
          '| v2.0 | January 2027 | secret `I1` note |',
          ...(options.includeV21Target === false ? [] : ['| v2.1 | TBD | secret `B1` note |']),
          '| v3.0 | not yet estimated | secret note |',
          '',
        ].join('\n');
  const indexMd = [
    '# Ladder',
    '',
    targetBlock,
    '## Master Execution Matrix',
    '',
    '| Order | Phase | Status | Title | Up | Down | Model | Mode | Effort |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    ...phases.map(
      (p, i) =>
        `| **${i + 1}** | **\`${p.id}\`** | \`${p.status.split(/\s+/)[0]}\` | Title ${p.id} | — | — | M | \`Normal\` | \`Low\` |`,
    ),
    '',
  ].join('\n');

  const files: Record<string, string> = {
    [LADDER_INDEX_REL]: indexMd,
    [README_REL]:
      options.readme ??
      `# App\n\n${ROADMAP_START_MARKER}\nold\n${ROADMAP_END_MARKER}\n\n## Footer\n`,
  };
  for (const p of phases) {
    files[`${LADDER_PHASES_REL}/${p.id}.md`] = phaseMarkdown(p);
  }
  return files;
}

describe('roadmap pure helpers', () => {
  it('parseMilestoneTargets parses only columns 1 and 2 and returns empty Map when absent', () => {
    const md = [
      '# Index',
      '| Milestone | Target (estimate, updated 2026-12-23) | Notes |',
      '| :--- | :--- | :--- |',
      '| **v2.0** | `January 2027` (tentative) | internal `PHYS-1A` |',
      '| v2.1 | not yet estimated | secret |',
      '| `v3.0` | **TBD** | more secret |',
      '',
      'trailing text',
    ].join('\n');
    const parsed = parseMilestoneTargets(md);
    expect([...parsed.entries()]).toEqual([
      ['v2.0', 'January 2027'],
      ['v2.1', 'TBD'],
      ['v3.0', 'TBD'],
    ]);
    expect(parseMilestoneTargets('# No table here\n').size).toBe(0);
  });

  it('normalizePublicStatus maps ladder statuses without leaking BLOCKED details', () => {
    expect(normalizePublicStatus('DONE')).toBe('Done');
    expect(normalizePublicStatus('IN_PROGRESS')).toBe('In Progress');
    expect(normalizePublicStatus('READY')).toBe('Planned');
    expect(normalizePublicStatus('BLOCKED (PHYS-1A, TOOLS-2)')).toBe('Planned');
  });

  it('escapeMermaidLabel strips breaking chars before truncating on word boundary within maxLen', () => {
    const input = 'Hello [world] "quoted" <tag> #hash; semi   with   extra words that exceed limit';
    const out = escapeMermaidLabel(input, 32);
    expect(out.length).toBeLessThanOrEqual(32);
    expect(out).not.toMatch(/["\[\]<>;#]/);
    expect(out.endsWith('…')).toBe(true);
    expect(out).not.toContain('  ');

    const exact = escapeMermaidLabel('Short "clean" label', 52);
    expect(exact).toBe('Short clean label');
  });

  it('injectReadmeRoadmap splices literally and rejects missing, duplicate, or inverted markers', () => {
    const base = `head\n${ROADMAP_START_MARKER}\nold\n${ROADMAP_END_MARKER}\ntail\n`;
    const injected = injectReadmeRoadmap(base, 'Cost $& and $$ literal');
    expect(injected).toBe(`head\n${ROADMAP_START_MARKER}\nCost $& and $$ literal\n${ROADMAP_END_MARKER}\ntail\n`);

    expect(() => injectReadmeRoadmap('no markers', 'x')).toThrow(/Missing/);
    expect(() => injectReadmeRoadmap(`${ROADMAP_START_MARKER}\n${ROADMAP_START_MARKER}\n${ROADMAP_END_MARKER}`, 'x')).toThrow(/Duplicate/);
    expect(() => injectReadmeRoadmap(`${ROADMAP_START_MARKER}\n${ROADMAP_END_MARKER}\n${ROADMAP_END_MARKER}`, 'x')).toThrow(/Duplicate/);
    expect(() => injectReadmeRoadmap(`${ROADMAP_END_MARKER}\n${ROADMAP_START_MARKER}`, 'x')).toThrow(/order/i);
  });

  it('renderMermaidRoadmap folds >15 planned nodes (ties to later release) and falls back to in-progress', () => {
    const targets = new Map<string, string>([
      ['v2.0', 'January 2027'],
      ['v2.1', 'TBD'],
      ['v3.0', 'TBD'],
    ]);
    const manyPlanned: PhaseNode[] = [
      ...Array.from({ length: 9 }, (_, i) =>
        makePhase({ id: `V20P${i}`, status: 'READY', release: 'v2.0', roadmap: `Feature A${i}` }),
      ),
      ...Array.from({ length: 9 }, (_, i) =>
        makePhase({ id: `V21P${i}`, status: 'READY', release: 'v2.1', roadmap: `Feature B${i}` }),
      ),
    ];
    const diagram = renderMermaidRoadmap(manyPlanned, targets, MAX_README_MERMAID_BOXES);
    const stats = validateMermaidGrammar(diagram);
    expect(stats.nodeCount).toBe(MAX_README_MERMAID_BOXES);
    expect(diagram).toContain('v2_1_more_planned["+3 more planned"]:::planned');
    expect(diagram).toContain('v2_0_more_planned["+2 more planned"]:::planned');
    expect(diagram).not.toMatch(/V20P|V21P/);

    const manyInProgress: PhaseNode[] = Array.from({ length: 6 }, (_, i) =>
      makePhase({ id: `IP${i}`, status: 'IN_PROGRESS', release: 'v2.0', roadmap: `Active ${i}` }),
    );
    const ipDiagram = renderMermaidRoadmap(manyInProgress, targets, 4);
    expect(validateMermaidGrammar(ipDiagram).nodeCount).toBe(4);
    expect(ipDiagram).toContain('v2_0_more_in_progress["+3 more in progress"]:::in_progress');

    expect(() => renderMermaidRoadmap(manyInProgress, targets, 0)).toThrow(/Cannot fit roadmap into maxBoxes=0/);
  });

  it('renderRoadmapDoc omits internal rows while counting them in aggregate totals and escapes pipes', () => {
    const doc: LadderDocument = {
      indexMd: '| Milestone | Target | Notes |\n| :--- | :--- | :--- |\n| v2.0 | January 2027 | x |\n',
      phaseFiles: new Map(),
      dirErrors: [],
      phases: [
        makePhase({ id: 'PUB1', status: 'DONE', release: 'v2.0', roadmap: 'First | feature' }),
        makePhase({ id: 'PUB2', status: 'READY', release: 'v2.0', roadmap: 'Second feature' }),
        makePhase({ id: 'INT1', status: 'DONE', release: 'internal', roadmap: 'Should not appear' }),
        makePhase({ id: 'INT2', status: 'BLOCKED', release: 'internal' }),
      ],
    };
    const md = renderRoadmapDoc(doc);
    const block = renderReadmeRoadmapBlock(doc);
    expect(md).toContain('**2 of 4 phases done** (1/2 user-facing features, 1/2 engineering & infrastructure)');
    expect(md).toContain('| Done | First \\| feature |');
    expect(md).not.toContain('Should not appear');
    expect(md).not.toContain('INT1');
    expect(md).not.toContain('PUB1');
    expect(md).toContain('[docs/FIRST-PRINCIPLES-ROADMAP.md](FIRST-PRINCIPLES-ROADMAP.md)');
    expect(block).toContain('**2 of 4 phases done**');
    expect(block).toContain('v2_0_done["First | feature"]:::done');
  });
});

describe('roadmap runner and static hygiene', () => {
  let repo: TmpRepo | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
  });

  it('writes deterministically, is idempotent, and detects drift in --check mode', () => {
    repo = makeTmpRepo({ files: fixtureFiles() });
    const first = runRoadmap({ root: repo.root });
    expect(first).toEqual({ ok: true, stale: [ROADMAP_DOC_REL, README_REL], errors: [] });
    const roadmap1 = readFileSync(join(repo.root, ROADMAP_DOC_REL), 'utf8');
    const readme1 = readFileSync(join(repo.root, README_REL), 'utf8');

    const second = runRoadmap({ root: repo.root });
    expect(second).toEqual({ ok: true, stale: [], errors: [] });
    expect(readFileSync(join(repo.root, ROADMAP_DOC_REL), 'utf8')).toBe(roadmap1);
    expect(readFileSync(join(repo.root, README_REL), 'utf8')).toBe(readme1);

    const tsxBin = join(REPO_ROOT, 'node_modules/.bin/tsx');
    const checkClean = spawnSync(tsxBin, [join(REPO_ROOT, 'scripts/roadmap.ts'), '--check'], {
      cwd: repo.root,
      encoding: 'utf8',
      env: childEnv(),
    });
    expect(checkClean.status, checkClean.stderr).toBe(0);

    repo.write(ROADMAP_DOC_REL, `${roadmap1}drift\n`);
    const checkStale = spawnSync(tsxBin, [join(REPO_ROOT, 'scripts/roadmap.ts'), '--check'], {
      cwd: repo.root,
      encoding: 'utf8',
      env: childEnv(),
    });
    expect(checkStale.status).toBe(1);
    expect(checkStale.stderr).toContain(`${ROADMAP_DOC_REL} is out of date; run npm run roadmap`);
  });

  it('fails closed on missing target table, missing public target row, invalid Release, or missing Roadmap', () => {
    repo = makeTmpRepo({ files: fixtureFiles({ targets: false }) });
    expect(runRoadmap({ root: repo.root }).errors.join('\n')).toMatch(/Missing "\| Milestone \| Target"/);
    repo.cleanup();

    repo = makeTmpRepo({ files: fixtureFiles({ includeV21Target: false }) });
    expect(runRoadmap({ root: repo.root }).errors.join('\n')).toMatch(/Missing milestone target row for "v2.1"/);
    repo.cleanup();

    repo = makeTmpRepo({
      files: fixtureFiles({
        phases: [{ id: 'A1', status: 'READY', release: 'v9.9', roadmap: 'bad' }],
      }),
    });
    expect(runRoadmap({ root: repo.root }).errors.join('\n')).toMatch(/invalid Release "v9.9"/);
    repo.cleanup();

    repo = makeTmpRepo({
      files: fixtureFiles({
        phases: [{ id: 'A1', status: 'READY', release: 'v2.0' }],
      }),
    });
    expect(runRoadmap({ root: repo.root }).errors.join('\n')).toMatch(/missing "\* \*\*Roadmap:\*\*" summary/);
    repo.cleanup();

    repo = makeTmpRepo({
      files: fixtureFiles({
        readme: '# No markers\n',
      }),
    });
    expect(runRoadmap({ root: repo.root }).errors.join('\n')).toMatch(/Missing <!-- roadmap:start -->/);
  });

  it('scripts/roadmap.ts has zero direct child_process or git module specifiers', () => {
    const src = readFileSync(join(REPO_ROOT, 'scripts/roadmap.ts'), 'utf8');
    const specifiers = [
      ...[...src.matchAll(/(?:^|\n)\s*import\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g)].map((m) => m[1]!),
      ...[...src.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]!),
      ...[...src.matchAll(/\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]!),
    ];
    for (const spec of specifiers) {
      expect(spec).not.toMatch(/child_process|\bgit\b/i);
    }
  });
});

describe('live repository roadmap invariants', () => {
  it('redacts all phase IDs and internal tokens across docs/ROADMAP.md and README roadmap block', () => {
    const doc = loadLadder(REPO_ROOT);
    expect(doc.dirErrors).toEqual([]);
    const targets = parseMilestoneTargets(doc.indexMd);
    expect(targets.get('v2.0')).toBe('Shipped 2026-12-24');
    expect(targets.get('v2.1')).toBe('Shipped 2026-12-28');
    expect(targets.get('v2.2')).toBe('TBD');
    expect(targets.get('v3.0')).toBe('TBD');
    for (const rel of PUBLIC_RELEASES) {
      expect(targets.get(rel)?.length ?? 0).toBeGreaterThan(0);
    }

    const roadmapMd = renderRoadmapDoc(doc);
    const readmeBlock = renderReadmeRoadmapBlock(doc);

    const escapedIds = doc.phases.map((p) => p.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const allIdsRegex = new RegExp(`(?<![A-Za-z0-9._-])(?:${escapedIds.join('|')})(?![A-Za-z0-9._-])`);

    for (const [label, text] of [
      ['docs/ROADMAP.md', roadmapMd],
      ['README roadmap block', readmeBlock],
    ] as const) {
      expect(text, `${label} redaction hit`).not.toMatch(REDACTION_REGEX);
      expect(text, `${label} phase ID hit`).not.toMatch(allIdsRegex);
      expect(text, `${label} internal prefix hit`).not.toMatch(STATIC_INTERNAL_PREFIX_REGEX);
    }

    const mermaidMatch = readmeBlock.match(/```mermaid\n([\s\S]*?)\n```/);
    expect(mermaidMatch).not.toBeNull();
    const grammar = validateMermaidGrammar(mermaidMatch![1]!);
    expect(grammar.nodeCount).toBeLessThanOrEqual(MAX_README_MERMAID_BOXES);
    // Live --check validates metadata/targets/markers without pinning on-disk freshness
    // across active ladder start/done transitions (CI enforces `npm run roadmap -- --check`).
    expect(runRoadmap({ root: REPO_ROOT, check: true }).errors).toEqual([]);
  });
});
