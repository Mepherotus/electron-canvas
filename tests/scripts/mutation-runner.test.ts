/**
 * @module tests/scripts/mutation-runner.test.ts — Regression tests for the 3-state mutation runner (`scripts/mutation-runner.mjs`).
 * @scope Unit-tests `buildMutatedFileContent`, `validateSpec`, `isUnder`, `classify`, `resolveControlTimeoutMs`, `resolveMutantTimeoutMs`, `parseArgs` and `createVitestConfigResolver` (config-list cache hits); runs the real runner end to end in disposable git repositories to check KILLED / SURVIVED / INVALID classification, the report receipt, the unmutated control run, pre-flight refusals, the Vite overlay (no `src/` writes, runtime relative imports, `overlay_not_loaded`), pool determinism, signal teardown, and `--recover` for stale, live, unreadable and manifest-less locks.
 * @anti-scope Must never run the runner against this repository's `src/`; every end-to-end case uses a temp repo from `tests/scripts/helpers/tmpRepo.ts`.
 * @invariants
 * - THE tests SHALL fail if a test assertion failure is not classified KILLED, a passing suite not SURVIVED, or a tsc error / snippet mismatch / new WebGPU error not INVALID.
 * - THE tests SHALL fail if the control timeout default, `--control-timeout`, per-spec `controlTimeoutMs`, `--timeout` floor, mutant timeout floor, or invalid-value `[FATAL]` exit changes.
 * - THE tests SHALL fail if a run leaves `.mutation-lock.json`, `.mutation-backup/` or a modified `src/` behind.
 * - THE tests SHALL fail if `--recover` touches files while the lock names a live process.
 * - THE tests SHALL fail if a hardened report does not record whether the TypeScript pre-check ran.
 * - THE tests SHALL fail if a run changes any byte or mtime under `src/`, if a mutated module with runtime relative imports is not KILLED, or if a mutant whose bytes were never served reports a verdict.
 * - THE tests SHALL fail if pool size changes a verdict or the report order, or if SIGTERM leaves a child process alive.
 * - THE tests SHALL fail if target-test Vitest config resolution spawns `vitest list` more than once per config across cache hits.
 * @see ../../scripts/mutation-runner.mjs
 */

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CONTROL_TIMEOUT_MS,
  buildMutatedFileContent,
  classify,
  computeChangedHunkMutantCoverage,
  createVitestConfigResolver,
  isUnder,
  parseArgs,
  resolveControlTimeoutMs,
  resolveMutantTimeoutMs,
  validateSpec,
  type VitestRunResult,
} from '../../scripts/mutation-runner.mjs';
import { childEnv, makeTmpRepo, waitFor, type TmpRepo } from './helpers/tmpRepo.js';

const RUNNER = 'scripts/mutation-runner.mjs';
const SCRIPTS = [RUNNER, 'scripts/mutation-precheck.mjs'];

describe('buildMutatedFileContent', () => {
  it('replaces exactly one occurrence and keeps LF endings', () => {
    const r = buildMutatedFileContent('a\nif (x > 1) {\nb\n', 'if (x > 1) {', 'if (x > 2) {');
    expect(r).toMatchObject({ ok: true, finalContent: 'a\nif (x > 2) {\nb\n' });
  });

  it('keeps CRLF endings and matches LF-written snippets against CRLF files', () => {
    const r = buildMutatedFileContent('a\r\nb\r\nc\r\n', 'a\nb', 'a\nB');
    expect(r).toMatchObject({ ok: true, finalContent: 'a\r\nB\r\nc\r\n' });
  });

  it('inserts `$` sequences literally (no String.replace patterns)', () => {
    const r = buildMutatedFileContent('const s = 1;\n', 'const s = 1;', "const s = '$&$1';");
    expect(r).toMatchObject({ ok: true, finalContent: "const s = '$&$1';\n" });
  });

  it('rejects zero, multiple, empty and identical matches', () => {
    expect(buildMutatedFileContent('x x', 'y', 'z')).toEqual({ ok: false, reason: 'snippet_match_count_0_expected_1' });
    expect(buildMutatedFileContent('x x', 'x', 'z')).toEqual({ ok: false, reason: 'snippet_match_count_2_expected_1' });
    expect(buildMutatedFileContent('x', '', 'z')).toEqual({ ok: false, reason: 'identical_or_empty_snippet' });
    expect(buildMutatedFileContent('x', 'x', 'x')).toEqual({ ok: false, reason: 'identical_or_empty_snippet' });
  });

  it('gives the same diffHash for the same edit', () => {
    const a = buildMutatedFileContent('p q', 'p', 'r');
    const b = buildMutatedFileContent('zz p', 'p', 'r');
    expect(a.ok && b.ok && a.diffHash === b.diffHash).toBe(true);
  });
});

describe('validateSpec / isUnder', () => {
  const good = { id: 'M1', targetFile: 'src/a.ts', targetTest: 'tests/a.test.ts', originalSnippet: 'a', mutatedSnippet: 'b' };

  it('accepts a well-formed spec', () => {
    expect(validateSpec([good])).toEqual([]);
  });

  it('rejects duplicate ids, unsafe ids and paths outside src/ or tests/', () => {
    const errors = validateSpec([
      good,
      { ...good },
      { ...good, id: '../evil' },
      { ...good, id: 'M3', targetFile: 'scripts/a.ts' },
      { ...good, id: 'M4', targetFile: 'src/../scripts/a.ts' },
      { ...good, id: 'M5', targetTest: '/abs/a.test.ts' },
      { ...good, id: 'M6', mutatedSnippet: 3 },
      null,
    ]);
    expect(errors.join('\n')).toMatch(/duplicate id M1/);
    expect(errors.join('\n')).toMatch(/mutants\[2\]: id must match/);
    expect(errors.join('\n')).toMatch(/\(M3\): targetFile must be/);
    expect(errors.join('\n')).toMatch(/\(M4\): targetFile must be/);
    expect(errors.join('\n')).toMatch(/\(M5\): targetTest must be/);
    expect(errors.join('\n')).toMatch(/\(M6\): originalSnippet and mutatedSnippet/);
    expect(errors.join('\n')).toMatch(/mutants\[7\]: not an object/);
  });

  it('isUnder normalises separators and refuses traversal', () => {
    expect(isUnder('src/sim/world.ts', 'src')).toBe(true);
    expect(isUnder('src\\sim\\world.ts', 'src')).toBe(true);
    expect(isUnder('srcx/a.ts', 'src')).toBe(false);
    expect(isUnder('src/../a.ts', 'src')).toBe(false);
    expect(isUnder(undefined, 'src')).toBe(false);
  });
});

describe('classify', () => {
  const base: VitestRunResult = { code: 1, timedOut: false, stderr: '', json: { success: false }, failureMessages: [], fileMessages: [], gpuSignals: new Set() };
  const control = { gpuSignals: new Set<string>() };

  it('SURVIVED when the run passes', () => {
    expect(classify({ ...base, code: 0, json: { success: true } }, control).status).toBe('SURVIVED');
  });

  it('KILLED on an assertion failure and scrubs host /home/ prefixes before 280-char truncation', () => {
    const r = classify({ ...base, failureMessages: ['AssertionError: expected 1 to be 2'] }, control);
    expect(r).toMatchObject({ status: 'KILLED', reason: 'assertion_error' });

    const pad = 'x'.repeat(235);
    const trace = `AssertionError: ${pad}\n    at /home/alice/repo/tests/a.test.ts:10:5`;
    const scrubbed = classify({ ...base, failureMessages: [trace] }, control);
    expect(scrubbed.status).toBe('KILLED');
    expect(scrubbed.failingAssertion).not.toMatch(/\/home\//);
  });

  it('INVALID on a WebGPU error in a failure message, even next to an assertion', () => {
    const r = classify({ ...base, failureMessages: ['GPUValidationError: binding size too small', 'AssertionError: expected 1 to be 2'] }, control);
    expect(r).toMatchObject({ status: 'INVALID' });
    expect(r.reason).toMatch(/^webgpu_validation_error/);
  });

  it('INVALID only for stderr WebGPU errors the control run did not print', () => {
    const run = { ...base, stderr: 'Uncaptured error: GPUValidationError', failureMessages: ['AssertionError: expected 1 to be 2'] };
    const sameAsControl = classify(run, { gpuSignals: new Set(classifySignals(run.stderr)) });
    expect(sameAsControl.status).toBe('KILLED');
    const fresh = classify({ ...run, gpuSignals: new Set(classifySignals(run.stderr)) }, control);
    expect(fresh.status).toBe('INVALID');
  });

  it('INVALID on timeouts, module-load errors and non-assertion exceptions', () => {
    expect(classify({ ...base, timedOut: true }, control)).toMatchObject({ status: 'INVALID', reason: 'timeout_exceeded' });
    expect(classify({ ...base, failureMessages: ['Error: Test timed out in 5000ms.'] }, control)).toMatchObject({ status: 'INVALID', reason: 'test_timeout' });
    expect(classify({ ...base, fileMessages: ['SyntaxError: Unexpected token'] }, control).reason).toMatch(/^module_load_error/);
    expect(classify({ ...base, failureMessages: ["TypeError: Cannot read properties of null (reading 'x')"] }, control)).toMatchObject({
      status: 'INVALID',
      reason: 'non_assertion_runtime_exception',
    });
  });

  it('INVALID when the GPU lock timed out before Vitest ran', () => {
    expect(classify({ ...base, code: 75, json: null }, control)).toMatchObject({ status: 'INVALID', reason: 'gpu_lock_timeout' });
  });

  it('C2: attributes finite_assertion vs nonfinite_assertion across all messages (both orders) and honors requireFiniteKill', () => {
    const finiteMsg = 'AssertionError: expected 1.25 to be close to 2.0';
    const nanMsg = 'AssertionError: expected NaN to be close to 2.0';
    const infMsg = 'AssertionError: Expected: 1\nReceived: -Infinity';

    expect(classify({ ...base, failureMessages: [finiteMsg] }, control)).toMatchObject({ status: 'KILLED', killKind: 'finite_assertion' });
    expect(classify({ ...base, failureMessages: [nanMsg] }, control)).toMatchObject({ status: 'KILLED', killKind: 'nonfinite_assertion' });
    expect(classify({ ...base, failureMessages: [nanMsg, infMsg] }, control)).toMatchObject({ status: 'KILLED', killKind: 'nonfinite_assertion' });

    // Both-order mixed finite + non-finite always attribute finite_assertion
    expect(classify({ ...base, failureMessages: [nanMsg, finiteMsg] }, control, { requireFiniteKill: true })).toMatchObject({
      status: 'KILLED',
      killKind: 'finite_assertion',
    });
    expect(classify({ ...base, failureMessages: [finiteMsg, infMsg] }, control, { requireFiniteKill: true })).toMatchObject({
      status: 'KILLED',
      killKind: 'finite_assertion',
    });

    // All non-finite with requireFiniteKill: true reclassifies as INVALID nonfinite_collateral_kill
    expect(classify({ ...base, failureMessages: [nanMsg, infMsg] }, control, { requireFiniteKill: true })).toMatchObject({
      status: 'INVALID',
      reason: 'nonfinite_collateral_kill',
      killKind: 'nonfinite_assertion',
    });
  });

  it('C2: computeChangedHunkMutantCoverage resolves baseRef from registry or HEAD~1 and measures hunk overlap', () => {
    const r = makeTmpRepo({
      files: {
        'src/m.ts': 'export function f(x: number): number {\n  return x + 1;\n}\nexport function g(y: number): number {\n  return y + 1;\n}\n',
      },
    });
    try {
      const baseHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.root, encoding: 'utf8' }).stdout.trim();
      // Single commit, no HEAD~1 -> null
      expect(computeChangedHunkMutantCoverage({ root: r.root, phaseId: 'PX-1', mutants: [] })).toBeNull();

      // Commit changes two separate hunks in src/m.ts plus a comment-only change
      r.write(
        'src/m.ts',
        '// comment only\nexport function f(x: number): number {\n  return x + 2;\n}\nexport function g(y: number): number {\n  return y + 2;\n}\n',
      );
      r.commit('feat(PX-1): edit two hunks');
      r.write(
        '.agent/tmp/model-registry.json',
        JSON.stringify({ activeDispatches: { worker: { phaseId: 'PX-1', baseHead } } }),
      );
      const cov = computeChangedHunkMutantCoverage({
        root: r.root,
        phaseId: 'PX-1',
        mutants: [{ targetFile: 'src/m.ts', originalSnippet: 'return x + 2;' }],
      });
      expect(cov).toEqual({ baseRef: baseHead, changedHunks: 2, coveredHunks: 1, fraction: 0.5 });

      // Non-src commit gives changedHunks: 0, fraction: null
      r.write('README.md', '# hi\n');
      r.commit('docs: readme');
      const noSrc = computeChangedHunkMutantCoverage({ root: r.root, phaseId: 'OTHER', mutants: [] });
      expect(noSrc).toEqual({ baseRef: 'HEAD~1', changedHunks: 0, coveredHunks: 0, fraction: null });
    } finally {
      r.cleanup();
    }
  });
});

/** The pattern sources `runVitest` would record for this stderr. */
function classifySignals(stderr: string): string[] {
  return [/GPUValidationError/i, /uncaptured ?error/i].filter((rx) => rx.test(stderr)).map((rx) => rx.source);
}

describe('control and mutant timeout separation', () => {
  const opts = { timeoutMs: 30_000 };

  it('defaults control timeout to 600000, honors --control-timeout and per-spec controlTimeoutMs, floored by --timeout', () => {
    expect(DEFAULT_CONTROL_TIMEOUT_MS).toBe(600_000);
    expect(resolveControlTimeoutMs({ mutants: [] }, opts)).toBe(600_000);
    expect(resolveControlTimeoutMs([], opts)).toBe(600_000);
    expect(resolveControlTimeoutMs({ controlTimeoutMs: 900_000 }, opts)).toBe(900_000);
    expect(resolveControlTimeoutMs({}, { timeoutMs: 30_000, controlTimeoutMs: 720_000 })).toBe(720_000);
    expect(resolveControlTimeoutMs({ controlTimeoutMs: 900_000 }, { timeoutMs: 1_000_000 })).toBe(1_000_000);
    expect(resolveControlTimeoutMs({ controlTimeoutMs: 1_200_000 }, { timeoutMs: 30_000, controlTimeoutMs: 450_000 })).toBe(450_000);
  });

  it('throws on invalid controlTimeoutMs and --control-timeout values', () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '600']) {
      expect(() => resolveControlTimeoutMs({ controlTimeoutMs: bad }, opts)).toThrow(/Invalid controlTimeoutMs/);
      expect(() => resolveControlTimeoutMs({}, { timeoutMs: 30_000, controlTimeoutMs: bad as never })).toThrow(/Invalid --control-timeout/);
    }
  });

  it('keeps the mutant timeout floor at 30000 even when the control timeout is raised', () => {
    const resolved = { ...opts, controlTimeoutMs: 900_000 };
    expect(resolveControlTimeoutMs({}, resolved)).toBe(900_000);
    expect(resolveMutantTimeoutMs(resolved, 100, 1)).toBe(30_000);
    expect(resolveMutantTimeoutMs(resolved, 20_000, 1)).toBe(60_000);
    expect(resolveMutantTimeoutMs(resolved, 20_000, 4)).toBe(120_000);
  });

  it('parseArgs parses --control-timeout and rejects invalid values with a thrown Error', () => {
    const argv = ['node', 'scripts/mutation-runner.mjs', 'docs/audits/X-mutants.json', '--stage', 'hardened', '--control-timeout', '900000'];
    expect(parseArgs(argv)).toMatchObject({ recoverOnly: false, mutantsPath: 'docs/audits/X-mutants.json', stage: 'hardened', timeoutMs: 30_000, controlTimeoutMs: 900_000 });
    expect(parseArgs([...argv.slice(0, 5), '--control-timeout=450000'])).toMatchObject({ controlTimeoutMs: 450_000 });
    expect(parseArgs([...argv.slice(0, 5), '--timeout', '120000'])).toMatchObject({ timeoutMs: 120_000 });
    for (const bad of ['0', '-5', 'abc', 'Infinity']) {
      expect(() => parseArgs(['node', 'scripts/mutation-runner.mjs', 'docs/audits/X-mutants.json', '--stage', 'baseline', '--control-timeout', bad])).toThrow(/Invalid --control-timeout/);
    }
  });
});

describe('vitest config resolution cache', () => {
  it('spawns vitest list once per config across multiple target tests', async () => {
    const calls: string[] = [];
    const listed: Record<string, string[]> = {
      'vitest.config.ts': ['tests/a.test.ts', 'tests/b.test.ts'],
      'vitest.gpu.config.ts': ['tests/gpu/c.test.ts'],
    };
    const resolve = createVitestConfigResolver(async (config: string) => {
      calls.push(config);
      return listed[config] ?? [];
    });
    expect(await resolve('tests/a.test.ts')).toBe('vitest.config.ts');
    expect(await resolve('tests/b.test.ts')).toBe('vitest.config.ts');
    expect(await resolve('tests/gpu/c.test.ts')).toBe('vitest.gpu.config.ts');
    expect(await resolve('tests/missing.test.ts')).toBeNull();
    expect(calls).toEqual(['vitest.config.ts', 'vitest.gpu.config.ts']);
  });
});

// ---------------------------------------------------------------------------
// End to end, in a disposable repository
// ---------------------------------------------------------------------------

const FIXTURE = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', strict: true, noEmit: true, skipLibCheck: true, types: [] }, include: ['src/**/*'] }),
  'vitest.config.ts': "import { defineConfig } from 'vitest/config';\nexport default defineConfig({ test: { include: ['tests/**/*.test.ts'], pool: 'threads', poolOptions: { threads: { singleThread: true, minThreads: 1, maxThreads: 1 } } } });\n",
  'src/m.ts': 'export function clamp(x: number): number {\n  if (x > 10) return 10;\n  return x;\n}\nexport const unused = 1;\n',
  'tests/m.test.ts': "import { expect, it } from 'vitest';\nimport { clamp } from '../src/m.js';\nit('clamps', () => {\n  expect(clamp(20)).toBe(10);\n  expect(clamp(3)).toBe(3);\n});\n",
};

const MUTANTS = [
  { id: 'K1', archetype: 'boundary', targetFile: 'src/m.ts', targetTest: 'tests/m.test.ts', originalSnippet: 'if (x > 10)', mutatedSnippet: 'if (x > 100)' },
  { id: 'S1', archetype: 'equivalent', targetFile: 'src/m.ts', targetTest: 'tests/m.test.ts', originalSnippet: 'export const unused = 1;', mutatedSnippet: 'export const unused = 2;' },
  { id: 'T1', archetype: 'type-break', targetFile: 'src/m.ts', targetTest: 'tests/m.test.ts', originalSnippet: 'clamp(x: number)', mutatedSnippet: 'clamp(x: string)' },
  { id: 'N1', archetype: 'no-match', targetFile: 'src/m.ts', targetTest: 'tests/m.test.ts', originalSnippet: 'not in the file', mutatedSnippet: 'x' },
];

interface Report {
  srcTreeClean: boolean;
  mutantsSha256: string;
  stages: Record<string, { counts: Record<string, number>; results: { id: string; status: string; reason: string }[] }>;
}

describe('mutation runner end to end', () => {
  let repo: TmpRepo | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
  });

  const setup = (extra: Record<string, string> = {}): TmpRepo => {
    repo = makeTmpRepo({ scripts: SCRIPTS, files: { ...FIXTURE, ...extra }, nodeModules: true });
    return repo;
  };
  const runRunner = (r: TmpRepo, ...args: string[]) =>
    spawnSync(process.execPath, [join(r.root, RUNNER), ...args], { cwd: r.root, env: childEnv(), encoding: 'utf8', timeout: 240_000 });
  const gitStatusSrc = (r: TmpRepo): string =>
    spawnSync('git', ['status', '--porcelain', '--', 'src/'], { cwd: r.root, encoding: 'utf8' }).stdout.trim();
  const leftovers = (r: TmpRepo): boolean => existsSync(join(r.root, '.mutation-lock.json')) || existsSync(join(r.root, '.mutation-backup'));

  it('classifies KILLED, SURVIVED and INVALID, restores src/ and writes a bound receipt', () => {
    const r = setup();
    r.write('docs/audits/X-mutants.json', JSON.stringify({ mutants: MUTANTS }));
    r.commit('spec');
    const res = runRunner(r, 'docs/audits/X-mutants.json', '--stage', 'baseline');
    expect(res.status, res.stdout + res.stderr).toBe(1); // INVALID mutants fail the stage
    const report = JSON.parse(readFileSync(join(r.root, 'docs/audits/X-mutation-report.json'), 'utf8')) as Report;
    const byId = Object.fromEntries(report.stages.baseline.results.map((x) => [x.id, x]));
    expect(byId.K1).toMatchObject({ status: 'KILLED', reason: 'assertion_error' });
    expect(byId.S1).toMatchObject({ status: 'SURVIVED' });
    expect(byId.T1).toMatchObject({ status: 'INVALID', reason: 'tsc_compile_error' });
    expect(byId.N1).toMatchObject({ status: 'INVALID', reason: 'snippet_match_count_0_expected_1' });
    expect(report.stages.baseline.counts).toEqual({ total: 4, KILLED: 1, SURVIVED: 1, INVALID: 2 });
    expect(report.srcTreeClean).toBe(true);
    expect(report.mutantsSha256).toBe(createHash('sha256').update(readFileSync(join(r.root, 'docs/audits/X-mutants.json'))).digest('hex'));
    expect(gitStatusSrc(r)).toBe('');
    expect(leftovers(r)).toBe(false);
  }, 240_000);

  it('hardened stage passes at 100 % kills and fails on a survivor', () => {
    const r = setup();
    r.write('docs/audits/H-mutants.json', JSON.stringify([MUTANTS[0]]));
    r.write('docs/audits/S-mutants.json', JSON.stringify([MUTANTS[0], MUTANTS[1]]));
    r.commit('spec');
    expect(runRunner(r, 'docs/audits/H-mutants.json', '--stage', 'hardened').status).toBe(0);
    const stage = (): Record<string, unknown> => (JSON.parse(readFileSync(join(r.root, 'docs/audits/H-mutation-report.json'), 'utf8')) as Report).stages.hardened;
    expect(stage().typecheckRan).toBe(true);
    expect(runRunner(r, 'docs/audits/H-mutants.json', '--stage', 'hardened', '--skip-typecheck').status).toBe(0);
    expect(stage().typecheckRan).toBe(false);
    const failed = runRunner(r, 'docs/audits/S-mutants.json', '--stage', 'hardened');
    expect(failed.status).toBe(1);
    expect(failed.stderr).toMatch(/SURVIVED the hardened test suite/);
    expect(leftovers(r)).toBe(false);
  }, 240_000);

  it('aborts before mutating when the control run fails', () => {
    const r = setup({ 'tests/m.test.ts': "import { expect, it } from 'vitest';\nit('already broken', () => { expect(1).toBe(2); });\n" });
    r.write('docs/audits/C-mutants.json', JSON.stringify([MUTANTS[0]]));
    r.commit('spec');
    const res = runRunner(r, 'docs/audits/C-mutants.json', '--stage', 'baseline', '--skip-typecheck');
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/Control run of tests\/m\.test\.ts .* fails on the unmutated tree/);
    expect(existsSync(join(r.root, 'docs/audits/C-mutation-report.json'))).toBe(false);
    expect(leftovers(r)).toBe(false);
  }, 240_000);

  it('refuses a dirty src/ and an invalid spec without writing a report', () => {
    const r = setup();
    r.write('docs/audits/D-mutants.json', JSON.stringify([{ ...MUTANTS[0], targetFile: 'scripts/x.ts' }]));
    r.commit('spec');
    const bad = runRunner(r, 'docs/audits/D-mutants.json', '--stage', 'baseline');
    expect(bad.status).toBe(1);
    expect(bad.stderr).toMatch(/targetFile must be a repo-relative path under src\//);
    r.write('src/m.ts', 'export const dirty = true;\n');
    const dirty = runRunner(r, 'docs/audits/D-mutants.json', '--stage', 'baseline');
    expect(dirty.status).toBe(1);
    expect(dirty.stderr).toMatch(/Dirty working tree in src\//);
    expect(existsSync(join(r.root, 'docs/audits/D-mutation-report.json'))).toBe(false);
  }, 60_000);

  it('main logs [FATAL] and exits 1 on an invalid control timeout option or spec field', () => {
    const r = setup();
    r.write('docs/audits/Bad-mutants.json', JSON.stringify({ controlTimeoutMs: 0, mutants: [MUTANTS[0]] }));
    r.commit('spec');
    const res = runRunner(r, 'docs/audits/Bad-mutants.json', '--stage', 'baseline');
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/\[FATAL\] Invalid controlTimeoutMs/);
    expect(leftovers(r)).toBe(false);
    const badCli = runRunner(r, 'docs/audits/Bad-mutants.json', '--stage', 'baseline', '--control-timeout', '0');
    expect(badCli.status).toBe(1);
    expect(badCli.stderr).toMatch(/\[FATAL\] Invalid --control-timeout/);
    expect(leftovers(r)).toBe(false);
  }, 60_000);

  describe('overlay', () => {
    const IMPORT_FIXTURE = {
      'src/dep.ts': 'export const BASE = 2;\n',
      'src/user.ts': "import { BASE } from './dep.js';\nexport const scaled = (x: number): number => x * BASE;\n",
      'tests/user.test.ts': "import { expect, it } from 'vitest';\nimport { scaled } from '../src/user.js';\nit('scales', () => { expect(scaled(3)).toBe(6); });\n",
    };
    const IMPORT_MUTANT = { id: 'I1', archetype: 'runtime-import', targetFile: 'src/user.ts', targetTest: 'tests/user.test.ts', originalSnippet: 'x * BASE', mutatedSnippet: 'x + BASE' };
    const results = (r: TmpRepo, spec: string): Record<string, { status: string; reason: string }> => {
      const report = JSON.parse(readFileSync(join(r.root, `docs/audits/${spec}-mutation-report.json`), 'utf8')) as Report;
      return Object.fromEntries(report.stages.baseline.results.map((x) => [x.id, x]));
    };
    const runSpec = (r: TmpRepo, name: string, mutants: object[], ...flags: string[]) => {
      r.write(`docs/audits/${name}-mutants.json`, JSON.stringify(mutants));
      r.commit('spec');
      return runRunner(r, `docs/audits/${name}-mutants.json`, '--stage', 'baseline', ...flags);
    };

    it('never touches src/: bytes and mtimes are identical after a run', () => {
      const r = setup();
      const file = join(r.root, 'src/m.ts');
      const before = [readFileSync(file, 'utf8'), statSync(file).mtimeMs];
      runSpec(r, 'B', [MUTANTS[0], MUTANTS[1]], '--skip-typecheck');
      expect([readFileSync(file, 'utf8'), statSync(file).mtimeMs]).toEqual(before);
      expect(existsSync(join(r.root, '.mutation-backup'))).toBe(false);
    }, 240_000);

    it('kills a mutant of a module with runtime relative imports', () => {
      const r = setup(IMPORT_FIXTURE);
      runSpec(r, 'I', [IMPORT_MUTANT]);
      expect(results(r, 'I').I1).toMatchObject({ status: 'KILLED', reason: 'assertion_error' });
    }, 240_000);

    it('reports INVALID when a signature break only fails in a dependent file', () => {
      const r = setup(IMPORT_FIXTURE);
      const res = runSpec(r, 'D', [{ ...IMPORT_MUTANT, id: 'D1', targetFile: 'src/dep.ts', originalSnippet: 'BASE = 2', mutatedSnippet: "BASE = 'two'" }]);
      expect(res.status).toBe(1);
      expect(results(r, 'D').D1).toMatchObject({ status: 'INVALID', reason: 'tsc_compile_error' });
    }, 240_000);

    it('reports overlay_not_loaded when the target test never imports the target', () => {
      const r = setup({ ...IMPORT_FIXTURE, 'tests/other.test.ts': "import { expect, it } from 'vitest';\nit('ignores the target', () => { expect(1).toBe(1); });\n" });
      const res = runSpec(r, 'O', [{ ...IMPORT_MUTANT, id: 'O1', targetTest: 'tests/other.test.ts' }], '--skip-typecheck');
      expect(res.status).toBe(1);
      expect(results(r, 'O').O1).toMatchObject({ status: 'INVALID', reason: 'overlay_not_loaded' });
    }, 240_000);

    it('gives the same verdicts in spec order at pool sizes 1 and 4', () => {
      const r = setup();
      const spec = [MUTANTS[1], MUTANTS[0], MUTANTS[3], MUTANTS[2]];
      runSpec(r, 'P', spec, '--node-pool', '1', '--skip-typecheck');
      const serial = results(r, 'P');
      runSpec(r, 'P', spec, '--node-pool', '4', '--skip-typecheck');
      const pooled = results(r, 'P');
      expect(Object.keys(pooled)).toEqual(['S1', 'K1', 'N1', 'T1']);
      expect(Object.fromEntries(Object.entries(pooled).map(([k, v]) => [k, v.status]))).toEqual(Object.fromEntries(Object.entries(serial).map(([k, v]) => [k, v.status])));
    }, 240_000);

    it('kills every pooled child on SIGTERM and leaves no lock', async () => {
      const r = setup({
        'tests/slow.test.ts':
          "import { writeFileSync } from 'node:fs';\nimport { it } from 'vitest';\nimport { clamp } from '../src/m.js';\nit('waits', async () => {\n  clamp(1);\n  if (!process.env.EC_MUTANT_TARGET) return;\n  writeFileSync(`pid-${process.pid}`, '');\n  await new Promise((done) => setTimeout(done, 60_000));\n}, 90_000);\n",
      });
      const slow = { targetFile: 'src/m.ts', targetTest: 'tests/slow.test.ts', archetype: 'slow' };
      const spec = [{ ...slow, id: 'W1', originalSnippet: 'if (x > 10)', mutatedSnippet: 'if (x > 11)' }, { ...slow, id: 'W2', originalSnippet: 'if (x > 10)', mutatedSnippet: 'if (x > 12)' }];
      r.write('docs/audits/W-mutants.json', JSON.stringify(spec));
      r.commit('spec');
      const child = spawn(process.execPath, [join(r.root, RUNNER), 'docs/audits/W-mutants.json', '--stage', 'baseline', '--skip-typecheck'], { cwd: r.root, env: childEnv(), stdio: 'ignore' });
      const exited = new Promise<number | null>((done) => child.on('close', done));
      const workers = (): number[] => readdirSync(r.root).filter((f) => f.startsWith('pid-')).map((f) => Number(f.slice(4)));
      expect(await waitFor(() => workers().length === 2, 90_000)).toBe(true);
      const pids = workers();
      child.kill('SIGTERM');
      expect(await exited).toBe(143);
      // A zombie has exited: PID 1 of a sandbox PID namespace may not reap it, so signal 0 alone reports it alive.
      const alive = (pid: number): boolean => {
        try {
          process.kill(pid, 0);
        } catch {
          return false;
        }
        try {
          const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
          return stat[stat.lastIndexOf(')') + 2] !== 'Z';
        } catch {
          return true;
        }
      };
      expect(await waitFor(() => !pids.some(alive), 5_000)).toBe(true);
      expect(leftovers(r)).toBe(false);
      expect(gitStatusSrc(r)).toBe('');
    }, 180_000);
  });

  describe('--recover', () => {
    const original = FIXTURE['src/m.ts'];
    const writeCrashState = (r: TmpRepo, lock: string | object, withManifest: boolean): void => {
      r.write('src/m.ts', 'MUTATED\n');
      if (withManifest) {
        r.write('.mutation-backup/orig', original);
        const sha = createHash('sha256').update(original).digest('hex');
        r.write('.mutation-backup/manifest.json', JSON.stringify({ files: { 'src/m.ts': { backup: join(r.root, '.mutation-backup/orig'), sha256: sha } } }));
      }
      r.write('.mutation-lock.json', typeof lock === 'string' ? lock : JSON.stringify(lock));
    };

    it('restores from the manifest and removes lock and backups after a crash', () => {
      const r = setup();
      writeCrashState(r, { pid: 2 ** 22 + 12345, targetFile: 'src/m.ts' }, true);
      const res = runRunner(r, '--recover');
      expect(res.status, res.stderr).toBe(0);
      expect(readFileSync(join(r.root, 'src/m.ts'), 'utf8')).toBe(original);
      expect(leftovers(r)).toBe(false);
    });

    it('refuses with exit 2 and touches nothing while the lock names a live process', () => {
      const r = setup();
      writeCrashState(r, { pid: process.pid, targetFile: 'src/m.ts' }, true);
      const res = runRunner(r, '--recover');
      expect(res.status).toBe(2);
      expect(readFileSync(join(r.root, 'src/m.ts'), 'utf8')).toBe('MUTATED\n');
      expect(existsSync(join(r.root, '.mutation-lock.json'))).toBe(true);
    });

    it('recovers from the manifest when the lock is unreadable', () => {
      const r = setup();
      writeCrashState(r, '{not json', true);
      const res = runRunner(r, '--recover');
      expect(res.status, res.stderr).toBe(0);
      expect(res.stderr).toMatch(/unreadable/);
      expect(readFileSync(join(r.root, 'src/m.ts'), 'utf8')).toBe(original);
      expect(leftovers(r)).toBe(false);
    });

    it('falls back to git checkout of the single locked file when no backup was recorded', () => {
      const r = setup();
      r.write('src/other.ts', 'export const keep = "uncommitted";\n');
      writeCrashState(r, { pid: 2 ** 22 + 12345, targetFile: 'src/m.ts' }, false);
      const res = runRunner(r, '--recover');
      expect(res.status, res.stderr).toBe(0);
      expect(readFileSync(join(r.root, 'src/m.ts'), 'utf8')).toBe(original);
      expect(readFileSync(join(r.root, 'src/other.ts'), 'utf8')).toMatch(/uncommitted/);
    });

    it('reports a clean workspace when there is no lock', () => {
      const r = setup();
      const res = runRunner(r, '--recover');
      expect(res.status).toBe(0);
      expect(res.stdout).toMatch(/No lockfile found/);
    });
  });
});
