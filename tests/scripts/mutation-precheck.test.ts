/**
 * @module tests/scripts/mutation-precheck.test.ts — Regression tests for the in-memory mutant pre-check (`scripts/mutation-precheck.mjs`).
 * @scope Unit-tests `maskWgslLiterals` and `testReadsTarget`, and runs `precheckSpec` over a disposable repository to check the single-file fast path, `.d.ts` escalation, `WGSL_*` masking, `--reference` handling and the overlay output.
 * @anti-scope Must never run against this repository's `src/` and never compile WGSL; the Dawn batch is covered by `tests/gpu/wgsl-check.test.ts`.
 * @invariants
 * - THE tests SHALL fail if an exported signature change is not escalated, or if its dependent-file error is missed.
 * - THE tests SHALL fail if a change to `WGSL_*` shader text escalates, or if masking hides a type change on any other exported constant.
 * - THE tests SHALL fail if `reference` mode accepts an identical or ambiguous snippet, or if a pre-check changes a file under `src/`.
 * @see ../../scripts/mutation-precheck.mjs
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { maskWgslLiterals, precheckSpec, testReadsTarget } from '../../scripts/mutation-precheck.mjs';
import { makeTmpRepo, type TmpRepo } from './helpers/tmpRepo.js';

const FIXTURE = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', strict: true, noEmit: true, skipLibCheck: true, types: [] }, include: ['src/**/*', 'tests/**/*'] }),
  'src/api.ts': 'export function scale(x: number): number {\n  const twice = x * 2;\n  return twice;\n}\nexport const MODE = \'fast\';\nexport const WGSL_DEMO = `@compute @workgroup_size(1) fn main() { let a = 1; }`;\n',
  'src/user.ts': "import { scale, MODE } from './api.js';\nexport const value: number = scale(2);\nexport const mode: 'fast' = MODE;\n",
  'tests/user.test.ts': "import { scale } from '../src/api.js';\nscale(1);\n",
};
const CHECKS = ['snippet', 'typescript'] as const;
const mutant = (id: string, originalSnippet: string, mutatedSnippet: string, extra: object = {}) => ({ id, targetFile: 'src/api.ts', targetTest: 'tests/user.test.ts', originalSnippet, mutatedSnippet, ...extra });

describe('maskWgslLiterals', () => {
  it('blanks only WGSL-named string constants', () => {
    const dts = 'export declare const WGSL_A = "fn a() {}\\n";\nexport declare const FIELDS_WGSL = "x";\nexport declare const MODE = "fast";\n';
    expect(maskWgslLiterals(dts)).toBe('export declare const WGSL_A = "<wgsl>";\nexport declare const FIELDS_WGSL = "<wgsl>";\nexport declare const MODE = "fast";\n');
  });
});

describe('testReadsTarget', () => {
  it('flags a direct disk read of the target, not an import or a comment', () => {
    expect(testReadsTarget("const s = readFileSync('src/sim/scene.ts', 'utf8');", 'src/sim/scene.ts')).toBe(true);
    expect(testReadsTarget("import { a } from '../../src/sim/scene.js';\n// see src/sim/scene.ts\nreadFileSync('other.json');", 'src/sim/scene.ts')).toBe(false);
  });
});

describe('precheckSpec', () => {
  let repo: TmpRepo | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
  });
  const setup = (): TmpRepo => {
    repo = makeTmpRepo({ files: FIXTURE, nodeModules: true });
    return repo;
  };
  const check = (r: TmpRepo, mutants: object[], options: object = {}) => precheckSpec(mutants, { root: r.root, checks: CHECKS, ...options });

  it('keeps an interior change on the fast path', () => {
    const r = check(setup(), [mutant('A', 'x * 2', 'x * 3')]);
    expect(r.ok).toBe(true);
    expect(r.mutants[0]).toMatchObject({ status: 'OK', escalated: false });
  }, 60_000);

  it('catches a local type error without escalating', () => {
    const r = check(setup(), [mutant('A', 'const twice = x * 2;', "const twice: string = x * 2;")]);
    expect(r.mutants[0]).toMatchObject({ status: 'INVALID', reason: 'tsc_compile_error', escalated: false });
  }, 60_000);

  it('escalates an exported signature change and finds the error in a dependent', () => {
    const r = check(setup(), [mutant('A', 'scale(x: number): number {\n  const twice = x * 2;\n  return twice;', 'scale(x: number): string {\n  const twice = x * 2;\n  return String(twice);')]);
    expect(r.mutants[0]).toMatchObject({ status: 'INVALID', reason: 'tsc_compile_error', escalated: true });
    expect(r.mutants[0].excerpt).toMatch(/src\/user\.ts/);
  }, 60_000);

  it('does not escalate a WGSL text change, but does escalate a type change on another constant', () => {
    const r = check(setup(), [mutant('W', 'let a = 1;', 'let a = 2;'), mutant('M', "MODE = 'fast'", "MODE = 'slow'")]);
    expect(r.mutants[0]).toMatchObject({ status: 'OK', escalated: false });
    expect(r.mutants[1]).toMatchObject({ status: 'INVALID', reason: 'tsc_compile_error', escalated: true });
  }, 60_000);

  it('rejects a target test that reads its target from disk', () => {
    const r0 = setup();
    r0.write('tests/reader.test.ts', "import { readFileSync } from 'node:fs';\nexport const s = readFileSync('src/api.ts', 'utf8');\n");
    const r = check(r0, [mutant('A', 'x * 2', 'x * 3', { targetTest: 'tests/reader.test.ts' })]);
    expect(r.mutants[0]).toMatchObject({ status: 'INVALID', reason: 'target_test_reads_source' });
  }, 60_000);

  it('downgrades only missing targets and zero matches in reference mode', () => {
    const r0 = setup();
    const spec = [mutant('M', 'a', 'b', { targetFile: 'src/absent.ts' }), mutant('Z', 'not in the file', 'x'), mutant('I', 'x * 2', 'x * 2'), mutant('T', 'x', 'y')];
    const strict = check(r0, spec);
    expect(strict.mutants.map((m) => m.status)).toEqual(['INVALID', 'INVALID', 'INVALID', 'INVALID']);
    const ref = check(r0, spec, { reference: true });
    expect(ref.mutants.map((m) => m.status)).toEqual(['SKIPPED', 'SKIPPED', 'INVALID', 'INVALID']);
    expect(ref.ok).toBe(false);
  }, 60_000);

  it('writes overlays only under overlayDir and leaves src/ alone', () => {
    const r0 = setup();
    const overlayDir = join(r0.root, '.overlay');
    const before = readFileSync(join(r0.root, 'src/api.ts'), 'utf8');
    const r = check(r0, [mutant('A', 'x * 2', 'x * 3')], { overlayDir });
    const file = r.mutants[0].overlayFile;
    expect(file).toBe(join(overlayDir, 'A', 'src/api.ts'));
    expect(file !== null && existsSync(file) && readFileSync(file, 'utf8').includes('x * 3')).toBe(true);
    expect(readFileSync(join(r0.root, 'src/api.ts'), 'utf8')).toBe(before);
  }, 60_000);
});
