/**
 * @module tests/scripts/mutation-precheck.test.ts — Regression tests for the in-memory mutant pre-check (`scripts/mutation-precheck.mjs`).
 * @scope Unit-tests `maskWgslLiterals`, `testReadsTarget`, `phaseIdFromSpec` and the `validateSpec` quarantine, and runs `precheckSpec` over a disposable repository to check the single-file fast path, `.d.ts` escalation, `WGSL_*` masking, `--reference` handling and the overlay output.
 * @anti-scope Must never run against this repository's `src/` and never compile WGSL; the Dawn batch is covered by `tests/gpu/wgsl-check.test.ts`.
 * @invariants
 * - THE tests SHALL fail if an exported signature change is not escalated, or if its dependent-file error is missed.
 * - THE tests SHALL fail if a change to `WGSL_*` shader text escalates, or if masking hides a type change on any other exported constant.
 * - THE tests SHALL fail if `reference` mode accepts an identical or ambiguous snippet, or if a pre-check changes a file under `src/`.
 * - THE tests SHALL fail if `validateSpec` accepts a quarantined snippet without an allowlist entry or `allowQuarantined`, or if a real spec trips a rule.
 * @see ../../scripts/mutation-precheck.mjs
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CONFIG, maskWgslLiterals, phaseIdFromSpec, precheckSpec, testReadsTarget, validateSpec } from '../../scripts/mutation-precheck.mjs';
import { makeTmpRepo, REPO_ROOT, type TmpRepo } from './helpers/tmpRepo.js';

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

describe('validateSpec quarantine', () => {
  const QUARANTINE_CONFIG = {
    quarantinedSnippets: [
      { id: 'junction-barrier-hack', pattern: /\b(?:paramJunctionBarriers|isPDopedSite)\b/, owner: 'PHYS-3', reason: 'conductor-to-P-doped +6.0 eV barrier heuristic' },
      { id: 'semi-bond-heuristics', pattern: /\b(?:thermoScale|efScale|isSemiSpot|vTarget)\b/, owner: 'PHYS-3', reason: 'piecewise semiconductor bond/hopping heuristic' },
      { id: 'jalpha-replenishment', pattern: /\bjAlpha\b/, owner: 'PHYS-2', reason: 'one-way longitudinal replenishment heuristic' },
    ],
    quarantineAllowlist: {},
  };
  it('ships an empty quarantine list after PHYS-3 retires the legacy heuristics', () => {
    expect(CONFIG.quarantinedSnippets).toEqual([]);
  });

  const quarantined = (id: string, extra: object = {}) => ({
    id,
    targetFile: 'src/webgpu/stages/push.ts',
    targetTest: 'tests/gpu/push.test.ts',
    originalSnippet: 'let a = 1;',
    mutatedSnippet: 'let a = thermoScale;',
    ...extra,
  });

  it.each([
    ['junction-barrier-hack', 'PHYS-3', 'if (isPDopedSite(i)) {'],
    ['junction-barrier-hack', 'PHYS-3', 'params.paramJunctionBarriers'],
    ['semi-bond-heuristics', 'PHYS-3', 'vTarget = 1.0;'],
    ['jalpha-replenishment', 'PHYS-2', 'const jAlpha = 0.05;'],
  ])('rejects a snippet of %s and names its owner', (rule, owner, snippet) => {
    const errors = validateSpec([quarantined('Q1', { originalSnippet: snippet, mutatedSnippet: 'x' })], { config: QUARANTINE_CONFIG });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('Q1');
    expect(errors[0]).toContain(rule);
    expect(errors[0]).toContain(owner);
  });

  it('checks the mutated snippet as well as the original, and matches whole words only', () => {
    expect(validateSpec([quarantined('Q1')], { config: QUARANTINE_CONFIG }).join('\n')).toContain('semi-bond-heuristics');
    expect(validateSpec([quarantined('Q2', { mutatedSnippet: 'let a = myThermoScale2;' })], { config: QUARANTINE_CONFIG })).toEqual([]);
  });

  it('lets an allowlisted mutant or allowQuarantined through, for that phase only', () => {
    const config = { ...QUARANTINE_CONFIG, quarantineAllowlist: { 'PX-1': ['Q1'] } };
    expect(validateSpec([quarantined('Q1')], { phaseId: 'PX-1', config })).toEqual([]);
    expect(validateSpec([quarantined('Q1')], { phaseId: 'PX-2', config })).toHaveLength(1);
    expect(validateSpec([quarantined('Q2')], { phaseId: 'PX-1', config })).toHaveLength(1);
    expect(validateSpec([quarantined('Q1')], { config })).toHaveLength(1);
    expect(validateSpec([quarantined('Q3', { allowQuarantined: true })], { config: QUARANTINE_CONFIG })).toEqual([]);
  });

  it('infers the phase from the spec file name', () => {
    expect(phaseIdFromSpec('docs/audits/GPU-ONLY-3-mutants.json')).toBe('GPU-ONLY-3');
    expect(phaseIdFromSpec('docs/audits/other.json')).toBeNull();
  });

  it('passes every spec in docs/audits', () => {
    const dir = join(REPO_ROOT, 'docs/audits');
    const specs = readdirSync(dir).filter((f) => f.endsWith('-mutants.json'));
    expect(specs.length).toBeGreaterThan(0);
    for (const file of specs) {
      const raw = JSON.parse(readFileSync(join(dir, file), 'utf8')) as object[] | { mutants: object[] };
      const mutants = Array.isArray(raw) ? raw : raw.mutants;
      expect(validateSpec(mutants, { phaseId: phaseIdFromSpec(file) }), file).toEqual([]);
    }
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
