/**
 * @module tests/scripts/ladder-mutation-gate.test.ts — Regression tests for the mutation hardening gate and the mutation-lock auto-heal in `scripts/ladder.ts`.
 * @scope Unit-tests `typecheckCoveredByReport`, `checkForbiddenImports` on fixtures and on this repository, and `checkMutationGate` against fixture audit directories (no spec, missing report, unreadable report, no hardened stage, INVALID / SURVIVED counts, `srcTreeClean`, spec hash drift, dirty `src/`); runs the real CLI in disposable repositories to check that `done` / `status-set ... DONE` refuse a gated phase without editing the ladder, accept it once the report passes, and that `validate` heals a stale `.mutation-lock.json` and fails while a live run holds it.
 * @anti-scope Must never edit this repository's `docs/ladder/`; CLI cases run on a copy in a temp repo.
 * @invariants
 * - THE tests SHALL fail if a phase with `docs/audits/<ID>-mutants.json` can be marked DONE while any gate condition fails.
 * - THE tests SHALL fail if a phase with a `Mutation Regression` field can be marked DONE on a stale or failing upstream report.
 * - THE tests SHALL fail if `validate` deletes a lock held by a live process.
 * - THE tests SHALL fail if an edit under `tests/scripts/` stales a report, or an edit elsewhere under `tests/` does not.
 * - THE tests SHALL fail if `done` accepts a forbidden import, or skips `tsc` without a report that ran it on an unchanged tree.
 * @see ../../scripts/ladder.ts
 * @see ../../scripts/mutation-runner.mjs
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LADDER_INDEX_REL, LADDER_PHASES_REL, checkForbiddenImports, checkMutationGate, loadLadder, typecheckCoveredByReport, type ForbiddenImportRule } from '../../scripts/ladder.js';
import { REPO_ROOT, childEnv, makeTmpRepo, type TmpRepo } from './helpers/tmpRepo.js';

const SPEC = '[{"id":"M1"}]\n';
const specSha = createHash('sha256').update(SPEC).digest('hex');
const passing = { srcTreeClean: true, mutantsSha256: specSha, stages: { hardened: { counts: { total: 1, KILLED: 1, SURVIVED: 0, INVALID: 0 } } } };

describe('checkMutationGate', () => {
  let dir = '';
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = '';
  });
  const fixture = (report?: object | string): string => {
    dir = mkdtempSync(join(tmpdir(), 'ec-gate-'));
    mkdirSync(join(dir, 'docs/audits'), { recursive: true });
    writeFileSync(join(dir, 'docs/audits/P1-mutants.json'), SPEC);
    if (report !== undefined) writeFileSync(join(dir, 'docs/audits/P1-mutation-report.json'), typeof report === 'string' ? report : JSON.stringify(report));
    return dir;
  };
  const clean = (): string => '';

  it('is not required for a phase without a mutants spec', () => {
    dir = mkdtempSync(join(tmpdir(), 'ec-gate-'));
    expect(checkMutationGate('P1', dir, clean)).toEqual({ required: false, failures: [] });
  });

  it('passes a clean hardened report bound to the current spec', () => {
    const report = { ...passing, gitHead: 'abc123' };
    expect(checkMutationGate('P1', fixture(report), clean, [], clean)).toEqual({ required: true, failures: [] });
  });

  it('fails when src/ or tests/ changed after the phase\'s own run', () => {
    const report = { ...passing, gitHead: 'abc123' };
    const result = checkMutationGate('P1', fixture(report), clean, [], () => 'tests/a.test.ts');
    expect(result.failures.join('\n')).toMatch(/stale; src\/ or tests\/ changed since abc123/);
  });

  it('fails when the phase\'s own report has no gitHead', () => {
    expect(checkMutationGate('P1', fixture(passing), clean, [], clean).failures.join('\n')).toMatch(/no gitHead recorded/);
  });

  it.each([
    ['missing report', undefined, /is missing; run npm run mutation:hardened/],
    ['unreadable report', '{oops', /is not valid JSON/],
    ['no hardened stage', { ...passing, stages: { baseline: {} } }, /no hardened stage/],
    ['INVALID mutants', { ...passing, stages: { hardened: { counts: { INVALID: 1, SURVIVED: 0 } } } }, /INVALID = 1 \(must be 0\)/],
    ['SURVIVED mutants', { ...passing, stages: { hardened: { counts: { INVALID: 0, SURVIVED: 2 } } } }, /SURVIVED = 2 \(must be 0\)/],
    ['dirty run', { ...passing, srcTreeClean: false }, /srcTreeClean is not true/],
    ['spec drift', { ...passing, mutantsSha256: 'stale' }, /mutantsSha256 does not match/],
  ])('fails on %s', (_label, report, message) => {
    const result = checkMutationGate('P1', fixture(report), clean);
    expect(result.required).toBe(true);
    expect(result.failures.join('\n')).toMatch(message);
  });

  it('fails on a dirty src/ or a failing git status', () => {
    expect(checkMutationGate('P1', fixture(passing), () => ' M src/a.ts').failures.join('\n')).toMatch(/src\/ has uncommitted changes/);
    expect(checkMutationGate('P1', dir, () => null).failures.join('\n')).toMatch(/git status --porcelain -- src\/ failed/);
  });

  describe('Mutation Regression', () => {
    const fresh = { ...passing, gitHead: 'abc123' };
    const unchanged = (): string => '';
    const regression = (report: object | string | undefined, changedSince: (root: string, ref: string) => string | null = unchanged) =>
      checkMutationGate('P2', fixture(report), clean, ['P1'], changedSince);

    it('is required even when the phase has no spec of its own, and passes a fresh report', () => {
      expect(regression(fresh)).toEqual({ required: true, failures: [] });
    });

    it('diffs against the commit the report ran at', () => {
      const refs: string[] = [];
      regression(fresh, (_root, ref) => {
        refs.push(ref);
        return '';
      });
      expect(refs).toEqual(['abc123']);
    });

    it.each([
      ['missing report', undefined, unchanged, /is missing; run npm run mutation:hardened/],
      ['SURVIVED mutants', { ...fresh, stages: { hardened: { counts: { INVALID: 0, SURVIVED: 1 } } } }, unchanged, /SURVIVED = 1 \(must be 0\)/],
      ['no gitHead', passing, unchanged, /no gitHead recorded/],
      ['change since the run', fresh, () => 'src/a.ts', /stale; src\/ or tests\/ changed since abc123:\nsrc\/a\.ts/],
      ['failing diff', fresh, () => null, /cannot diff against gitHead abc123/],
    ])('fails on %s', (_label, report, changedSince, message) => {
      const result = regression(report, changedSince);
      expect(result.required).toBe(true);
      expect(result.failures.join('\n')).toMatch(message);
    });

    it('fails when the named spec does not exist', () => {
      dir = mkdtempSync(join(tmpdir(), 'ec-gate-'));
      expect(checkMutationGate('P2', dir, clean, ['P1']).failures.join('\n')).toMatch(/P1-mutants\.json is missing \(named by Mutation Regression\)/);
    });
  });
});

describe('report staleness exemption', () => {
  let repo: TmpRepo | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
  });

  it('ignores edits under tests/scripts/ and still catches any other test edit', () => {
    repo = makeTmpRepo({ files: { 'tests/scripts/a.test.ts': 'one\n', 'tests/gpu/a.test.ts': 'one\n', 'docs/audits/P1-mutants.json': SPEC } });
    const r = repo;
    r.commit('fixture');
    const gitHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).stdout.trim();
    r.write('docs/audits/P1-mutation-report.json', JSON.stringify({ ...passing, gitHead }));

    r.write('tests/scripts/a.test.ts', 'two\n');
    expect(checkMutationGate('P1', r.root).failures).toEqual([]);
    r.write('tests/scripts/helpers/new.ts', 'new\n');
    r.commit('harness change');
    expect(checkMutationGate('P1', r.root).failures).toEqual([]);

    r.write('tests/gpu/a.test.ts', 'two\n');
    const failures = checkMutationGate('P1', r.root).failures.join('\n');
    expect(failures).toMatch(/stale; src\/ or tests\/ changed since/);
    expect(failures).toContain('tests/gpu/a.test.ts');
    expect(failures).not.toContain('tests/scripts');
  });
});

describe('typecheckCoveredByReport', () => {
  let dir = '';
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = '';
  });
  const gate = { required: true, failures: [] };
  const report = (extra: object = {}) => ({ ...passing, gitHead: 'abc123', stages: { hardened: { typecheckRan: true, counts: { INVALID: 0, SURVIVED: 0 } } }, ...extra });
  const fixture = (body: object): string => {
    dir = mkdtempSync(join(tmpdir(), 'ec-tsc-'));
    mkdirSync(join(dir, 'docs/audits'), { recursive: true });
    writeFileSync(join(dir, 'docs/audits/P1-mutants.json'), SPEC);
    writeFileSync(join(dir, 'docs/audits/P1-mutation-report.json'), JSON.stringify(body));
    return dir;
  };
  const unchanged = (): string => '';

  it('skips the compile only for a report that ran it on an unchanged tree', () => {
    expect(typecheckCoveredByReport('P1', gate, fixture(report()), unchanged)).toBe(true);
  });

  it.each([
    ['a changed .ts input', report(), () => 'scripts/a.ts'],
    ['a failing diff', report(), () => null],
    ['a --skip-typecheck report', report({ stages: { hardened: { typecheckRan: false, counts: { INVALID: 0, SURVIVED: 0 } } } }), unchanged],
    ['a report that predates the field', { ...passing, gitHead: 'abc123' }, unchanged],
    ['no gitHead', report({ gitHead: undefined }), unchanged],
  ])('runs the compile on %s', (_label, body, changedSince) => {
    expect(typecheckCoveredByReport('P1', gate, fixture(body), changedSince)).toBe(false);
  });

  it('runs the compile when the gate is not required or failed, or the phase has only regression reports', () => {
    const root = fixture(report());
    expect(typecheckCoveredByReport('P1', { required: false, failures: [] }, root, unchanged)).toBe(false);
    expect(typecheckCoveredByReport('P1', { required: true, failures: ['x'] }, root, unchanged)).toBe(false);
    expect(typecheckCoveredByReport('P2', gate, root, unchanged)).toBe(false);
  });
});

describe('checkForbiddenImports', () => {
  let repo: TmpRepo | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
  });
  const RULES: ForbiddenImportRule[] = [{ in: ['src/webgpu/**', 'tests/gpu/**'], forbid: ['src/sim/engine.ts'], except: ['tests/gpu/allowed.test.ts'], typeOnlyExcept: ['src/webgpu/typed.ts'] }];
  const check = (files: Record<string, string>): string[] => {
    repo = makeTmpRepo({ files });
    return checkForbiddenImports(repo.root, RULES);
  };

  it.each([
    ['a value import', "import { Engine } from '../sim/engine.js';\n"],
    ['a multi-line import', "import {\n  Engine,\n  other,\n} from '../sim/engine.js';\n"],
    ['a type import', "import type { Engine } from '../sim/engine.js';\n"],
    ['a re-export', "export { Engine } from '../sim/engine.js';\n"],
    ['a star re-export', "export * from '../sim/engine.js';\n"],
    ['a side-effect import', "import '../sim/engine.js';\n"],
    ['a dynamic import', "const m = await import('../sim/engine.js');\n"],
    ['an import with no extension', "import { Engine } from '../sim/engine';\n"],
    ['an import of the .ts path', "import { Engine } from '../sim/engine.ts';\n"],
  ])('flags %s', (_label, source) => {
    expect(check({ 'src/webgpu/a.ts': source })).toEqual(['src/webgpu/a.ts imports src/sim/engine.ts']);
  });

  it('resolves specifiers from the importing file, and reaches nested directories', () => {
    expect(check({ 'tests/gpu/helpers/a.ts': "import { Engine } from '../../../src/sim/engine.js';\n" })).toEqual(['tests/gpu/helpers/a.ts imports src/sim/engine.ts']);
  });

  it('flags an untracked file, which the Worker may not have committed yet', () => {
    repo = makeTmpRepo({});
    repo.write('src/webgpu/new.ts', "import { Engine } from '../sim/engine.js';\n");
    expect(checkForbiddenImports(repo.root, RULES)).toEqual(['src/webgpu/new.ts imports src/sim/engine.ts']);
  });

  it('ignores comments, other modules, other directories and excepted files', () => {
    expect(check({
      'src/webgpu/a.ts': "/**\n * @anti-scope Must never import `Engine` from '../sim/engine.js'.\n */\n// import { Engine } from '../sim/engine.js';\nimport { x } from '../sim/engine2.js';\nimport { y } from 'engine.js';\nexport const z = 'from ../sim/engine.js';\n",
      'src/ui/a.ts': "import { Engine } from '../sim/engine.js';\n",
      'tests/gpu/allowed.test.ts': "import { Engine } from '../../src/sim/engine.js';\n",
    })).toEqual([]);
  });

  it('lets a typeOnlyExcept file name the module in a type import only', () => {
    expect(check({ 'src/webgpu/typed.ts': "import type { Engine } from '../sim/engine.js';\n" })).toEqual([]);
    repo?.cleanup();
    expect(check({ 'src/webgpu/typed.ts': "import { Engine } from '../sim/engine.js';\n" })).toEqual(['src/webgpu/typed.ts imports src/sim/engine.ts']);
  });

  it('fails closed outside a git repository', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ec-nogit-'));
    try {
      expect(checkForbiddenImports(dir, RULES).join('\n')).toMatch(/git ls-files failed/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('passes on this repository, which holds the real exceptions', () => {
    expect(checkForbiddenImports(REPO_ROOT)).toEqual([]);
  });
});

describe('ladder CLI in a disposable repo', () => {
  let repo: TmpRepo | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
  });
  const PHASE = '7A';
  const copyRealLadder = (): Record<string, string> => {
    const rowRegex = new RegExp(
      '^(\\|\\s*\\*\\*\\d+\\*\\*\\s*\\|\\s*\\*\\*`' + PHASE + '`\\*\\*\\s*\\|\\s*)`[^`]+`(\\s*\\|)',
      'm',
    );
    const rawIndex = readFileSync(join(REPO_ROOT, LADDER_INDEX_REL), 'utf8');
    const indexMd = rawIndex.replace(rowRegex, '$1`READY`$2');
    if (indexMd === rawIndex && !new RegExp('\\*\\*`' + PHASE + '`\\*\\*\\s*\\|\\s*`READY`').test(rawIndex)) {
      throw new Error(`copyRealLadder: could not reset the ${PHASE} row in ${LADDER_INDEX_REL}`);
    }
    const files: Record<string, string> = { [LADDER_INDEX_REL]: indexMd };
    const phasesDir = join(REPO_ROOT, LADDER_PHASES_REL);
    for (const name of readdirSync(phasesDir)) {
      if (!name.endsWith('.md')) continue;
      let text = readFileSync(join(phasesDir, name), 'utf8');
      if (name === `${PHASE}.md`) {
        text = text
          .replace(/^\* \*\*Status:\*\*\s*.+$/m, '* **Status:** READY')
          .replace(/^[ \t]*\* \*\*Mutation Regression:\*\*.*(?:\r?\n|$)/gm, '');
      }
      files[`${LADDER_PHASES_REL}/${name}`] = text;
    }
    return files;
  };
  const setup = (): TmpRepo => {
    repo = makeTmpRepo({
      scripts: ['scripts/mutation-runner.mjs', 'scripts/mutation-precheck.mjs'],
      files: copyRealLadder(),
    });
    return repo;
  };
  const ladder = (r: TmpRepo, ...args: string[]) =>
    spawnSync(process.execPath, [join(REPO_ROOT, 'node_modules/tsx/dist/cli.mjs'), join(REPO_ROOT, 'scripts/ladder.ts'), ...args], {
      cwd: r.root,
      env: childEnv(),
      encoding: 'utf8',
      timeout: 60_000,
    });
  const ladderText = (r: TmpRepo): string => {
    const doc = loadLadder(r.root);
    return [doc.indexMd, ...doc.phases.map((p) => p.rawBlock)].join('\n---\n');
  };
  const phaseStatus = (r: TmpRepo): string => {
    const block = readFileSync(join(r.root, `${LADDER_PHASES_REL}/${PHASE}.md`), 'utf8');
    return /^\* \*\*Status:\*\*\s*(\S+)/m.exec(block)?.[1] ?? '';
  };

  it('done and status-set DONE refuse a gated phase and leave the ladder untouched', () => {
    const r = setup();
    r.write(`docs/audits/${PHASE}-mutants.json`, SPEC);
    const before = ladderText(r);
    for (const args of [['done', PHASE], ['status-set', PHASE, 'DONE'], ['mark', PHASE, 'as', 'DONE']]) {
      const res = ladder(r, ...args);
      expect(res.status, args.join(' ')).toBe(1);
      expect(res.stderr).toMatch(new RegExp(`Refusing to mark Phase ${PHASE} as DONE`));
    }
    expect(ladderText(r)).toBe(before);
  }, 120_000);

  it('done accepts the phase once the hardened report passes', () => {
    const r = setup();
    r.write(`docs/audits/${PHASE}-mutants.json`, SPEC);
    const gitHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).stdout.trim();
    r.write(`docs/audits/${PHASE}-mutation-report.json`, JSON.stringify({ ...passing, gitHead }));
    const res = ladder(r, 'done', PHASE);
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toMatch(/Mutation hardening gate passed/);
    expect(phaseStatus(r)).toBe('DONE');
  }, 60_000);

  it('done refuses a phase while the project fails to compile, and accepts it once it does', () => {
    repo = makeTmpRepo({
      nodeModules: true,
      files: {
        ...copyRealLadder(),
        'tsconfig.json': '{"compilerOptions":{"strict":true,"noEmit":true,"types":[],"skipLibCheck":true},"include":["src/**/*"]}',
        'src/a.ts': 'export const a: number = "not a number";\n',
      },
    });
    const r = repo;
    r.commit('broken types');
    r.write(`docs/audits/${PHASE}-mutants.json`, SPEC);
    const gitHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).stdout.trim();
    r.write(`docs/audits/${PHASE}-mutation-report.json`, JSON.stringify({ ...passing, gitHead }));
    const refused = ladder(r, 'done', PHASE);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/tsc --noEmit failed/);
    expect(refused.stderr).toMatch(/TS2322/);
    expect(phaseStatus(r)).not.toBe('DONE');

    r.write('src/a.ts', 'export const a: number = 1;\n');
    r.commit('fixed');
    const newHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).stdout.trim();
    r.write(`docs/audits/${PHASE}-mutation-report.json`, JSON.stringify({ ...passing, gitHead: newHead }));
    const accepted = ladder(r, 'done', PHASE);
    expect(accepted.status, accepted.stderr).toBe(0);
    expect(phaseStatus(r)).toBe('DONE');
  }, 120_000);

  it('done skips tsc only while a report that ran it still matches every .ts input', () => {
    repo = makeTmpRepo({
      nodeModules: true,
      files: {
        ...copyRealLadder(),
        'tsconfig.json': '{"compilerOptions":{"strict":true,"noEmit":true,"types":[],"skipLibCheck":true},"include":["src/**/*","scripts/**/*"]}',
        'src/a.ts': 'export const a: number = "not a number";\n',
      },
    });
    const r = repo;
    r.write(`docs/audits/${PHASE}-mutants.json`, SPEC);
    r.commit('broken types the report will vouch for');
    const gitHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).stdout.trim();
    r.write(`docs/audits/${PHASE}-mutation-report.json`, JSON.stringify({ ...passing, gitHead, stages: { hardened: { typecheckRan: true, counts: { total: 1, KILLED: 1, SURVIVED: 0, INVALID: 0 } } } }));

    r.write('scripts/tool.ts', 'export const t = 1;\n');
    const refused = ladder(r, 'done', PHASE);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/tsc --noEmit failed/);

    rmSync(join(r.root, 'scripts/tool.ts'));
    const accepted = ladder(r, 'done', PHASE);
    expect(accepted.status, accepted.stderr).toBe(0);
    expect(phaseStatus(r)).toBe('DONE');
  }, 120_000);

  it('done refuses a forbidden import and leaves the ladder untouched', () => {
    const r = setup();
    r.write('src/webgpu/a.ts', "import { Engine } from '../sim/engine.js';\nexport const e = Engine;\n");
    const before = ladderText(r);
    const res = ladder(r, 'done', PHASE);
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/forbidden imports/);
    expect(res.stderr).toContain('src/webgpu/a.ts imports src/sim/engine.ts');
    expect(ladderText(r)).toBe(before);
  }, 60_000);

  it('done enforces a Mutation Regression field against the real git history', () => {
    const r = setup();
    const phaseRel = `${LADDER_PHASES_REL}/${PHASE}.md`;
    const withField = readFileSync(join(r.root, phaseRel), 'utf8');
    const head = withField.indexOf('* **Missing Information / TODOs:**\n') + '* **Missing Information / TODOs:**\n'.length;
    r.write(phaseRel, `${withField.slice(0, head)}  * **Mutation Regression:** \`PARITY-1\`\n${withField.slice(head)}`);
    r.write('docs/audits/PARITY-1-mutants.json', SPEC);
    r.write('src/a.ts', 'export const a = 1;\n');
    r.commit('before the run');
    const gitHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).stdout.trim();
    r.write('docs/audits/PARITY-1-mutation-report.json', JSON.stringify({ ...passing, gitHead }));
    r.write('src/a.ts', 'export const a = 2;\n');
    r.commit('after the run');

    const stale = ladder(r, 'done', PHASE);
    expect(stale.status).toBe(1);
    expect(stale.stderr).toMatch(/stale; src\/ or tests\/ changed since/);
    expect(phaseStatus(r)).not.toBe('DONE');

    const newHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).stdout.trim();
    r.write('docs/audits/PARITY-1-mutation-report.json', JSON.stringify({ ...passing, gitHead: newHead }));
    r.commit('report only');
    const accepted = ladder(r, 'done', PHASE);
    expect(accepted.status, accepted.stderr).toBe(0);
    expect(phaseStatus(r)).toBe('DONE');
  }, 120_000);

  it('validate heals a stale mutation lock, then validates', () => {
    const r = setup();
    r.write('.mutation-lock.json', JSON.stringify({ pid: 2 ** 22 + 12345 }));
    const res = ladder(r, 'validate');
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toMatch(/Ladder DAG validated cleanly/);
    expect(existsSync(join(r.root, '.mutation-lock.json'))).toBe(false);
  }, 60_000);

  it('validate fails and keeps the lock while a live run holds it', () => {
    const r = setup();
    r.write('.mutation-lock.json', JSON.stringify({ pid: process.pid }));
    const res = ladder(r, 'validate');
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/mutation recovery exited with 2/);
    expect(existsSync(join(r.root, '.mutation-lock.json'))).toBe(true);
  }, 60_000);
});
