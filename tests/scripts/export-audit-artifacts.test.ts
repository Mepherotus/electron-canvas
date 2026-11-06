/**
 * @module tests/scripts/export-audit-artifacts.test.ts — Regression tests for `npm run audit:export`.
 * @scope Tests the four bundles, the review and phase selection, the log tail, tracked-only snapshots, missing inputs and symlinked output directories, in disposable repositories.
 * @anti-scope Must never write to this repository's `artifacts/audit/`: every run sets `EC_AUDIT_EXPORT_DIR`.
 * @invariants
 * - THE tests SHALL fail if any of the four bundles is absent, if an untracked file reaches the snapshot, or if a missing optional input stops the export.
 * @see ../../scripts/export-audit-artifacts.mjs
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { childEnv, makeTmpRepo, type TmpRepo } from './helpers/tmpRepo.js';

const SCRIPT = 'scripts/export-audit-artifacts.mjs';
const BUNDLES = ['AUDIT-REVIEW-LATEST.md', 'AUDIT-GOVERNANCE-AND-LADDER.md', 'AUDIT-CODEBASE-SNAPSHOT.md', 'AUDIT-GRAPH-AND-CONTRACTS.md'];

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

  it('writes all four bundles with the configured contents', () => {
    const log = Array.from({ length: 60 }, (_, i) => `log line ${i}`).join('\n');
    const { r, dir } = setup({
      'AGENTS.md': '# rules\n',
      'docs/IMPLEMENTATION-LADDER.md': '# ladder\n',
      'docs/logs/ELEPHANT-LOG.md': `${log}\n`,
      'docs/adr/0001-x.md': '# adr one\n',
      'src/a.ts': 'export const a = 1;\n',
      'tests/a.test.ts': 'const t = 1;\n',
      'graphify-out/GRAPH_REPORT.md': '# graph\n',
      'docs/generated/MODULE-CONTRACTS.md': '# contracts\n',
    });
    const res = run(r, dir);
    expect(res.status, res.stderr).toBe(0);
    for (const name of BUNDLES) expect(existsSync(join(dir, name)), name).toBe(true);

    const snapshot = read(dir, BUNDLES[2]);
    for (const heading of ['# FILE: src/a.ts', '# FILE: tests/a.test.ts', '# FILE: docs/adr/0001-x.md', `# FILE: ${SCRIPT}`]) expect(snapshot).toContain(heading);
    expect(snapshot).toContain('export const a = 1;');

    const governance = read(dir, BUNDLES[1]);
    expect(governance).toContain('# rules');
    expect(governance).toContain('# ladder');
    expect(governance).toContain('(last 50 of 60 lines)');
    expect(governance).toContain('log line 59');
    expect(governance).not.toContain('log line 9\n');

    const graph = read(dir, BUNDLES[3]);
    expect(graph).toContain('# graph');
    expect(graph).toContain('# contracts');
  });

  it('leaves untracked and binary files out of the snapshot', () => {
    const { r, dir } = setup({ 'src/tracked.ts': 'export const t = 1;\n', 'src/binary.bin': 'a\0b' });
    r.commit('fixture');
    r.write('src/untracked.ts', 'export const u = 1;\n');
    expect(run(r, dir).status).toBe(0);
    const snapshot = read(dir, BUNDLES[2]);
    expect(snapshot).toContain('# FILE: src/tracked.ts');
    expect(snapshot).not.toContain('src/untracked.ts');
    expect(snapshot).not.toContain('src/binary.bin');
  });

  it('picks the newest review and the phase of the newest slice, and honours --review and --phase', () => {
    const { r, dir } = setup({ 'docs/audits/PX-1-mutants.json': '{"mutants":[]}' });
    r.write('.agent/tmp/old-review.md', 'older review\n');
    r.write('.agent/tmp/new-review.md', 'newer review\n');
    r.write('.agent/tmp/phase-PX-0-slice.md', 'slice zero\n');
    r.write('.agent/tmp/phase-PX-1-slice.md', 'slice one\n');
    r.write('.agent/tmp/phase-PX-1-goldfish.md', 'goldfish one\n');
    r.write('.agent/tmp/phase-PX-1-goldfish-gate.json', '{"passed":true}');
    const old = new Date(Date.now() - 3_600_000);
    utimesSync(join(r.root, '.agent/tmp/old-review.md'), old, old);
    utimesSync(join(r.root, '.agent/tmp/phase-PX-0-slice.md'), old, old);

    expect(run(r, dir).status).toBe(0);
    const latest = read(dir, BUNDLES[0]);
    for (const text of ['newer review', 'slice one', 'goldfish one', '{"passed":true}', '{"mutants":[]}']) expect(latest).toContain(text);
    expect(latest).not.toContain('older review');

    expect(run(r, dir, '--review', '.agent/tmp/old-review.md', '--phase', 'PX-0').status).toBe(0);
    const chosen = read(dir, BUNDLES[0]);
    expect(chosen).toContain('older review');
    expect(chosen).toContain('slice zero');
    expect(chosen).not.toContain('slice one');
  });

  it('still writes every bundle when optional inputs are missing, and names them', () => {
    const { r, dir } = setup();
    expect(run(r, dir).status).toBe(0);
    for (const name of BUNDLES) expect(existsSync(join(dir, name)), name).toBe(true);
    expect(read(dir, BUNDLES[0])).toContain('(no review file found)');
    expect(read(dir, BUNDLES[1])).toContain('# FILE: AGENTS.md\n\n(missing when this bundle was exported)');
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
    for (const name of BUNDLES) expect(existsSync(join(dir, name)), name).toBe(true);
  });
});
