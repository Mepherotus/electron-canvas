/**
 * @module tests/scripts/export-audit-artifacts.test.ts — Regression tests for `npm run audit:export`.
 * @scope Tests the `review/` size limit and order, slice and digest pagination, stale part cleanup, review selection, the `snapshots/` bundles on every run, flat-file cleanup, the log tail, tracked-only snapshots, the file marker inside each fence, missing inputs and symlinked output directories, in disposable repositories.
 * @anti-scope Must never write to this repository's `artifacts/audit/`: every run sets `EC_AUDIT_EXPORT_DIR`.
 * @invariants
 * - THE tests SHALL fail if a slice or digest part passes the size limit, loses any text or splits inside a section that fits, if a stale part survives a run, or if `.agents/tools/` leaves the snapshot.
 * - THE tests SHALL fail if a `review/` file passes its size limit or drops a higher section for a lower one, if a stale review reaches it, if any snapshot is absent after a run, if a flat `AUDIT-*.md` survives a run, if an untracked file reaches the snapshot, if a fenced file does not name itself on its first line, or if a missing optional input stops the export.
 * - THE tests SHALL fail if the digest keeps a long finding label, or changes any text after a label.
 * @see ../../scripts/export-audit-artifacts.mjs
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { childEnv, makeTmpRepo, type TmpRepo } from './helpers/tmpRepo.js';

const SCRIPT = 'scripts/export-audit-artifacts.mjs';
const REVIEW = 'review/AUDIT-REVIEW-LATEST.md';
const SLICE = 'review/AUDIT-PHASE-SLICE.md';
const GOVERNANCE = 'snapshots/SNAPSHOT-GOVERNANCE-AND-LADDER.md';
const CODEBASE = 'snapshots/SNAPSHOT-CODEBASE.md';
const GRAPH = 'snapshots/SNAPSHOT-GRAPH-AND-CONTRACTS.md';
const ALL = [REVIEW, SLICE, GOVERNANCE, CODEBASE, GRAPH];
const LIMIT = 14_000;

describe('audit:export', () => {
  let repo: TmpRepo | null = null;
  let out: string | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
    if (out) rmSync(out, { recursive: true, force: true });
    out = null;
  });

  const setup = (files: Record<string, string> = {}): { r: TmpRepo; dir: string } => {
    repo = makeTmpRepo({ scripts: [SCRIPT], files });
    out = mkdtempSync(join(tmpdir(), 'ec-audit-export-'));
    return { r: repo, dir: join(out, 'audit') };
  };
  const run = (r: TmpRepo, dir: string, ...args: string[]) =>
    spawnSync(process.execPath, [join(r.root, SCRIPT), ...args], { cwd: r.root, env: childEnv({ EC_AUDIT_EXPORT_DIR: dir }), encoding: 'utf8' });
  const read = (dir: string, name: string): string => readFileSync(join(dir, name), 'utf8');

  const PHASE_FILES: Record<string, string> = {
    '.agent/tmp/phase-PX-1-slice.md': '# Phase PX-1\nslice body\n',
    '.agent/tmp/phase-PX-1-goldfish.md': '# Stage G1\nnarrative to drop\n### G1-1 🟡 Major — a gap\n- **Evidence:** `a.ts:1`\n\n0 🔴 Blocker | 1 🟡 Major | 0 🟢 Nit\n',
    '.agent/tmp/phase-PX-1-goldfish-gate.json': JSON.stringify({ passed: true, auditEntries: 7, violations: [], breaches: [], counts: { Major: 1 } }),
    'docs/audits/PX-1-mutants.json': JSON.stringify({ mutants: [{ id: 'M1', targetFile: 'src/a.ts', targetTest: 'tests/a.test.ts', archetype: 'sign', originalSnippet: 'SECRET_SNIPPET' }] }),
  };

  it('writes all five files on every run, with no option', () => {
    const log = Array.from({ length: 60 }, (_, i) => `log line ${i}`).join('\n');
    const { r, dir } = setup({
      'AGENTS.md': '# rules\n',
      'docs/ladder/INDEX.md': [
        '# Ladder Index',
        '',
        '## Master Execution Matrix',
        '',
        '| Order | Phase | Status | Title | Up | Down | Model | Mode | Effort |',
        '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
        '| **1** | **`D1`** | `DONE` | Done One | — | — | M | `Normal` | `Low` |',
        '| **2** | **`D2`** | `DONE` | Done Two | — | — | M | `Normal` | `Low` |',
        '| **3** | **`O1`** | `READY` | Open One | — | — | M | `Normal` | `Low` |',
        '',
      ].join('\n'),
      'docs/ladder/phases/D1.md': '## Phase `D1`: Done One\n\n* **Status:** DONE\n\ndone-one-body\n',
      'docs/ladder/phases/D2.md': '## Phase `D2`: Done Two\n\n* **Status:** DONE\n\ndone-two-body\n',
      'docs/ladder/phases/O1.md': '## Phase `O1`: Open One\n\n* **Status:** READY\n\nopen-one-body\n',
      'docs/logs/ELEPHANT-LOG.md': `${log}\n`,
      'docs/adr/0001-x.md': '# adr one\n',
      'src/a.ts': 'export const a = 1;\n',
      'tests/a.test.ts': 'const t = 1;\n',
      'graphify-out/GRAPH_REPORT.md': '# graph\n',
      'docs/generated/MODULE-CONTRACTS.md': '# contracts\n',
    });
    const res = run(r, dir);
    expect(res.status, res.stderr).toBe(0);
    for (const name of ALL) expect(existsSync(join(dir, name)), name).toBe(true);

    const snapshot = read(dir, CODEBASE);
    for (const heading of ['# FILE: src/a.ts', '# FILE: tests/a.test.ts', '# FILE: docs/adr/0001-x.md', `# FILE: ${SCRIPT}`]) expect(snapshot).toContain(heading);
    expect(snapshot).toContain('~~~~~~\n// FILE: src/a.ts\nexport const a = 1;\n~~~~~~');
    expect(snapshot).toContain('# FILE: tests/a.test.ts\n\n~~~~~~\n// FILE: tests/a.test.ts\nconst t = 1;');

    const governance = read(dir, GOVERNANCE);
    expect(governance).toContain('# rules');
    expect(governance).toContain('# Ladder Index');
    expect(governance).toContain('open-one-body');
    expect(governance).not.toContain('done-one-body');
    expect(governance).not.toContain('done-two-body');
    expect(governance).toContain('<!-- omitted 2 DONE phase file(s) from docs/ladder/phases/ -->');
    expect(governance).toContain('(last 50 of 60 lines)');
    expect(governance).toContain('log line 59');
    expect(governance).not.toContain('log line 9\n');

    // Requesting --phase D1 includes D1 even though it is DONE, while still omitting D2.
    expect(run(r, dir, '--phase', 'D1').status).toBe(0);
    const govWithDone = read(dir, GOVERNANCE);
    expect(govWithDone).toContain('done-one-body');
    expect(govWithDone).not.toContain('done-two-body');
    expect(govWithDone).toContain('open-one-body');
    expect(govWithDone).toContain('<!-- omitted 1 DONE phase file(s) from docs/ladder/phases/ -->');

    const graph = read(dir, GRAPH);
    expect(graph).toContain('# graph');
    expect(graph).toContain('# contracts');

  });

  it('names the file inside every fence with the comment marker of its language, and leaves Markdown unfenced', () => {
    const { r, dir } = setup({
      'scripts/run.sh': 'echo run\n',
      'scripts/tool.py': 'print(1)\n',
      'scripts/ci.yml': 'on: push\n',
      'scripts/tool.ts': 'export const t = 1;\n',
      'docs/adr/0001-x.md': '# adr one\n',
    });
    expect(run(r, dir).status).toBe(0);
    const snapshot = read(dir, CODEBASE);
    expect(snapshot).toContain('~~~~~~\n# FILE: scripts/run.sh\necho run\n~~~~~~');
    expect(snapshot).toContain('~~~~~~\n# FILE: scripts/tool.py\nprint(1)\n~~~~~~');
    expect(snapshot).toContain('~~~~~~\n# FILE: scripts/ci.yml\non: push\n~~~~~~');
    expect(snapshot).toContain('~~~~~~\n// FILE: scripts/tool.ts\nexport const t = 1;\n~~~~~~');
    expect(snapshot).toContain('# FILE: docs/adr/0001-x.md\n\n# adr one\n');
    expect(snapshot).not.toContain('// FILE: docs/adr/0001-x.md');
  });

  it('removes flat AUDIT files from the root and leaves everything else there', () => {
    const { r, dir } = setup();
    mkdirSync(dir, { recursive: true });
    for (const name of ['AUDIT-REVIEW-LATEST.md', 'AUDIT-CODEBASE-SNAPSHOT.md', 'AUDIT-GRAPH-AND-CONTRACTS.md']) writeFileSync(join(dir, name), 'old');
    writeFileSync(join(dir, 'keep.md'), 'not ours');
    expect(run(r, dir).status).toBe(0);
    expect(readdirSync(dir).sort()).toEqual(['keep.md', 'review', 'snapshots']);
    for (const name of ALL) expect(existsSync(join(dir, name)), name).toBe(true);
  });

  it('leaves untracked and binary files out of the snapshot', () => {
    const { r, dir } = setup({ 'src/tracked.ts': 'export const t = 1;\n', 'src/binary.bin': 'a\0b' });
    r.commit('fixture');
    r.write('src/untracked.ts', 'export const u = 1;\n');
    expect(run(r, dir).status).toBe(0);
    const snapshot = read(dir, CODEBASE);
    expect(snapshot).toContain('# FILE: src/tracked.ts');
    expect(snapshot).not.toContain('src/untracked.ts');
    expect(snapshot).not.toContain('src/binary.bin');
  });

  it('shortens finding labels in the digest and keeps the text after each label byte-for-byte', () => {
    const { r, dir } = setup({ ...PHASE_FILES, 'docs/ladder/INDEX.md': '# ladder\n' });
    const body = [
      '- **Slice location:** `src/a.ts:9` — **Evidence:** stays here',
      '- **Evidence:** `src/a.ts:1` — `const a = 1; // - **Why it matters:** quoted`',
      '- **Why it matters:** ctrl.state has no totalCharge(); tsc fails.',
      '- **Suggestion:** call snapshotTotalCharge(snap).',
      '  - **Evidence:** nested lines keep their label',
    ];
    r.write('.agent/tmp/phase-PX-1-goldfish.md', `### G1-1 🟡 Major — a gap\n${body.join('\n')}\n\n0 🔴 Blocker | 1 🟡 Major | 0 🟢 Nit\n`);
    expect(run(r, dir).status).toBe(0);
    expect(read(dir, REVIEW)).toContain([
      '### G1-1 🟡 Major — a gap',
      '- **Loc:** `src/a.ts:9` — **Evidence:** stays here',
      '- **Ev:** `src/a.ts:1` — `const a = 1; // - **Why it matters:** quoted`',
      '- **Why:** ctrl.state has no totalCharge(); tsc fails.',
      '- **Fix:** call snapshotTotalCharge(snap).',
      '  - **Evidence:** nested lines keep their label',
    ].join('\n'));
  });

  it('orders the digest by signal and keeps findings, not the stage narrative', () => {
    const { r, dir } = setup(PHASE_FILES);
    r.write('.agent/tmp/px-1-external-review.md', 'delta brief\n');
    expect(run(r, dir).status).toBe(0);
    const digest = read(dir, REVIEW);
    const order = ['Phase: PX-1', '"passed":true', 'delta brief', '### G1-1 🟡 Major — a gap', '| M1 | src/a.ts | tests/a.test.ts | sign |'].map((t) => digest.indexOf(t));
    expect(order.every((at) => at >= 0), JSON.stringify(order)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(digest).toContain('`a.ts:1`');
    expect(digest).not.toContain('narrative to drop');
    expect(digest).not.toContain('SECRET_SNIPPET');
    expect(digest).not.toContain('slice body');
    expect(read(dir, SLICE)).toContain('slice body');
  });

  it('never picks up a stale review, and takes one only by name or by --review', () => {
    const { r, dir } = setup(PHASE_FILES);
    r.write('.agent/tmp/gpu-only-scaffold-review.md', 'stale scaffold review\n');
    r.write('.agent/tmp/phase-PX-0-slice.md', 'slice zero\n');
    r.write('.agent/tmp/px-0-external-review.md', 'review of the older phase\n');
    const old = new Date(Date.now() - 3_600_000);
    utimesSync(join(r.root, '.agent/tmp/phase-PX-0-slice.md'), old, old);

    expect(run(r, dir).status).toBe(0);
    const latest = read(dir, REVIEW);
    expect(latest).toContain('Phase: PX-1');
    expect(latest).toContain('(no review file for this phase)');
    expect(latest).not.toContain('stale scaffold review');
    expect(latest).not.toContain('review of the older phase');

    r.write('.agent/tmp/phase-PX-1-review.md', 'another phase named file\n');
    expect(run(r, dir).status).toBe(0);
    expect(read(dir, REVIEW)).toContain('(no review file for this phase)');

    r.write('.agent/tmp/px-1-external-review.md', 'phase named review\n');
    expect(run(r, dir).status).toBe(0);
    expect(read(dir, REVIEW)).toContain('phase named review');

    expect(run(r, dir, '--review', '.agent/tmp/gpu-only-scaffold-review.md', '--phase', 'PX-0').status).toBe(0);
    const chosen = read(dir, REVIEW);
    expect(chosen).toContain('stale scaffold review');
    expect(chosen).toContain('Phase: PX-0');
    expect(read(dir, SLICE)).toContain('slice zero');
  });

  it('pages the digest on finding boundaries within the limit, keeps the top, cuts nothing and drops stale parts', () => {
    const block = (i: number) => `### G1-${i} 🟢 Nit — finding ${i}\n${'- **Evidence:** 🔴 detail line\n'.repeat(80)}\n`;
    const { r, dir } = setup({
      ...PHASE_FILES,
      '.agent/tmp/phase-PX-1-goldfish.md': `${Array.from({ length: 12 }, (_, i) => block(i + 1)).join('')}0 🔴 Blocker | 0 🟡 Major | 12 🟢 Nit\n`,
    });
    r.write('.agent/tmp/phase-PX-1-slice.md', `${'slice line\n'.repeat(4000)}`);
    expect(run(r, dir).status).toBe(0);
    const digests = readdirSync(join(dir, 'review')).filter((f) => f.startsWith('AUDIT-REVIEW-LATEST')).sort((a, b) => a.length - b.length || a.localeCompare(b));
    expect(digests.length).toBeGreaterThan(1);
    expect(digests[1]).toBe('AUDIT-REVIEW-LATEST-2.md');
    digests.forEach((name, i) => {
      expect(readFileSync(join(dir, 'review', name)).length, name).toBeLessThanOrEqual(LIMIT);
      expect(read(dir, `review/${name}`).startsWith(`<!-- ${name} at `)).toBe(true);
      expect(read(dir, `review/${name}`)).toContain(`(part ${i + 1} of ${digests.length})`);
    });
    const joined = digests.map((name) => read(dir, `review/${name}`)).join('');
    expect(joined).not.toContain('�');
    expect(joined).not.toContain('(truncated');
    for (let i = 1; i <= 12; i++) expect(joined.match(new RegExp(`### G1-${i} `, 'g')), `finding ${i}`).toHaveLength(1);
    expect(joined.indexOf('| M1 | src/a.ts')).toBeGreaterThan(joined.indexOf('### G1-12 '));
    expect(read(dir, REVIEW)).toContain('Phase: PX-1');
    for (const name of digests.slice(1)) expect(read(dir, `review/${name}`).replace(/^<!-- .* -->\n\n/, '')).toMatch(/^#/);

    expect(readFileSync(join(dir, SLICE)).length).toBeLessThanOrEqual(LIMIT);
    expect(read(dir, SLICE)).not.toContain('(truncated');

    r.write('.agent/tmp/phase-PX-1-goldfish.md', '### G1-1 🟢 Nit — small\n\n0 🔴 Blocker | 0 🟡 Major | 1 🟢 Nit\n');
    expect(run(r, dir).status).toBe(0);
    expect(existsSync(join(dir, 'review/AUDIT-REVIEW-LATEST-2.md'))).toBe(false);
    expect(read(dir, REVIEW).startsWith('# Review digest')).toBe(true);
  });

  const SLICE_PATH = '.agent/tmp/phase-PX-1-slice.md';
  const partNames = (dir: string): string[] =>
    readdirSync(join(dir, 'review'))
      .filter((f) => f.startsWith('AUDIT-PHASE-SLICE'))
      .sort((a, b) => a.length - b.length || a.localeCompare(b));
  const partBody = (dir: string, name: string): string => read(dir, `review/${name}`).replace(/^<!-- .* -->\n\n/, '');

  it('pages an over-limit slice on section boundaries, loses nothing and lists every part', () => {
    const section = (i: number) => `### Section ${i}\n${`body ${i} 🔴\n`.repeat(200)}`;
    const body = `# Phase PX-1\n${Array.from({ length: 12 }, (_, i) => section(i)).join('')}`;
    const { r, dir } = setup(PHASE_FILES);
    r.write(SLICE_PATH, body);
    expect(run(r, dir).status).toBe(0);

    const names = partNames(dir);
    expect(names.length).toBeGreaterThan(2);
    expect(names[1]).toBe('AUDIT-PHASE-SLICE-2.md');
    names.forEach((name, i) => {
      const raw = readFileSync(join(dir, 'review', name));
      expect(raw.length, name).toBeLessThanOrEqual(LIMIT);
      expect(raw.toString('utf8')).toMatch(new RegExp(`^<!-- ${name.replace(/\./g, '\\.')} at \\S+: phase PX-1 \\(part ${i + 1} of ${names.length}\\) -->\\n\\n`));
      if (i > 0) expect(partBody(dir, name).startsWith('### Section ')).toBe(true);
    });
    expect(names.map((name) => partBody(dir, name)).join('')).toBe(body);
    expect(read(dir, REVIEW)).toContain(`Slice: ${names.join(', ')}\n`);
  });

  it('falls back to line boundaries, then to whole characters, when one block cannot fit', () => {
    const lines = 'a line in one long block\n'.repeat(2000);
    const longLine = `${'🔴'.repeat(9000)}\n`;
    const { r, dir } = setup(PHASE_FILES);
    r.write(SLICE_PATH, `${lines}${longLine}`);
    expect(run(r, dir).status).toBe(0);
    const names = partNames(dir);
    expect(names.length).toBeGreaterThan(2);
    const bodies = names.map((name) => partBody(dir, name));
    for (const name of names) expect(readFileSync(join(dir, 'review', name)).length, name).toBeLessThanOrEqual(LIMIT);
    expect(bodies.join('')).toBe(`${lines}${longLine}`);
    expect(bodies.join('')).not.toContain('�');
    expect(bodies[0].endsWith('\n')).toBe(true);
  });

  it('removes stale parts when the slice shrinks, and leaves one plain file', () => {
    const { r, dir } = setup(PHASE_FILES);
    r.write(SLICE_PATH, `${'### Section\nbody\n'.repeat(3000)}`);
    expect(run(r, dir).status).toBe(0);
    expect(partNames(dir).length).toBeGreaterThan(1);

    r.write(SLICE_PATH, '# Phase PX-1\nsmall\n');
    expect(run(r, dir).status).toBe(0);
    expect(partNames(dir)).toEqual(['AUDIT-PHASE-SLICE.md']);
    expect(read(dir, SLICE)).toMatch(/^<!-- AUDIT-PHASE-SLICE\.md at \S+: phase PX-1 -->\n\n# Phase PX-1/);
    expect(read(dir, REVIEW)).toContain('Slice: AUDIT-PHASE-SLICE.md\n');
  });

  it('includes tracked .agents/tools/ files in the codebase snapshot', () => {
    const { r, dir } = setup({ '.agents/tools/repo-tools/src/core.mjs': 'export const c = 1;\n', '.agents/plugins/skip.md': 'not a tool\n' });
    expect(run(r, dir).status).toBe(0);
    const snapshot = read(dir, CODEBASE);
    expect(snapshot).toContain('# FILE: .agents/tools/repo-tools/src/core.mjs');
    expect(snapshot).not.toContain('.agents/plugins/skip.md');
  });

  it('still writes all five files when optional inputs are missing, and names them', () => {
    const { r, dir } = setup();
    expect(run(r, dir).status).toBe(0);
    expect(read(dir, REVIEW)).toContain('(no phase slice found)');
    expect(read(dir, REVIEW)).toContain('(no review file for this phase)');
    expect(read(dir, SLICE)).toContain('(no phase slice found)');
    for (const name of ALL) expect(existsSync(join(dir, name)), name).toBe(true);
    expect(read(dir, GOVERNANCE)).toContain('# FILE: AGENTS.md\n\n(missing when this bundle was exported)');
    expect(read(dir, GOVERNANCE)).toContain('# FILE: docs/ladder/INDEX.md\n\n(missing when this bundle was exported)');
  });

  it('refuses a --review path that does not exist, and writes nothing', () => {
    const { r, dir } = setup();
    const res = run(r, dir, '--review', 'nope.md');
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/no such review file/);
    expect(existsSync(dir)).toBe(false);
  });

  it('writes through an existing directory reached by a symlink, and resolves a relative directory against the root', () => {
    const { r, dir } = setup();
    mkdirSync(dir, { recursive: true });
    const link = join(r.root, 'linked-audit');
    symlinkSync(dir, link, 'dir');
    expect(run(r, 'linked-audit').status).toBe(0);
    for (const name of ALL) expect(existsSync(join(dir, name)), name).toBe(true);
  });

  it('ignores phase-<ID>-slice-cold.md when choosing the active slice and paginates a large auto-extracted appendix within 14,000 B', () => {
    const appendixLines = Array.from({ length: 240 }, (_, i) => `- \`src/mod-${i}.ts\`: tracked`).join('\n');
    const sliceWithAppendix = [
      '# Phase PX-1: Test',
      '- **Status:** READY',
      '',
      '## Functional Description',
      '',
      '* Main contract.',
      '',
      '## Auto-Extracted Code-Fit & Blast-Radius Context',
      '',
      '### Reverse Importers & WGSL Consumers',
      ...Array.from({ length: 140 }, (_, i) => `- \`src/file-${i}.ts\`\n  - 1-hop src/: \`src/caller-${i}.ts\` [uncited]`),
      '',
      '### Cited Path Tracking & Downstream Promotion Dry-Run',
      appendixLines,
      '',
    ].join('\n');
    const { r, dir } = setup({
      ...PHASE_FILES,
      '.agent/tmp/phase-PX-1-slice.md': sliceWithAppendix,
      '.agent/tmp/phase-PX-9-slice-cold.md': '# Phase PX-9: Cold Should Be Ignored\n',
    });
    const future = new Date(Date.now() + 60_000);
    utimesSync(join(r.root, '.agent/tmp/phase-PX-9-slice-cold.md'), future, future);
    const res = run(r, dir);
    expect(res.status, res.stderr).toBe(0);
    expect(read(dir, REVIEW)).toContain('Phase: PX-1');
    expect(read(dir, REVIEW)).not.toContain('PX-9');
    const names = partNames(dir);
    expect(names.length).toBeGreaterThan(1);
    for (const name of names) {
      expect(readFileSync(join(dir, 'review', name)).length, name).toBeLessThanOrEqual(LIMIT);
    }
    expect(names.map((name) => partBody(dir, name)).join('')).toBe(sliceWithAppendix);
  });
});
