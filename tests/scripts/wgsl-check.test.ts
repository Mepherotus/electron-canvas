/**
 * @module tests/scripts/wgsl-check.test.ts — Unit tests for WGSL composition and module selection in `scripts/wgsl-check.ts` (no GPU).
 * @scope Verifies `composeWgsl` (in-place include inlining, cycle and unknown-include errors, every real module composes without leftover `${WGSL_*}` markers) and `affectedModules` (declared modules plus transitive includers; all modules when no file is given). Dawn compilation is covered by `tests/gpu/wgsl-check.test.ts`.
 * @anti-scope Must never create a WebGPU device.
 * @invariants
 * - THE tests SHALL fail if a mutated helper module would not select every entry-point module that includes it, since the mutation runner relies on that set to catch shader breakage.
 * @see ../../scripts/wgsl-check.ts
 */

import { describe, expect, it } from 'vitest';
import { collectWgslModules, parseWgsl, type WgslModule } from '../../scripts/export-wgsl-index.js';
import { affectedModules, composeWgsl } from '../../scripts/wgsl-check.js';

const mod = (name: string, file: string, text: string, includes: string[] = []): WgslModule => ({ name, file, line: 1, text, includes });
const marker = (name: string): string => `/* \${${name}} */`;

describe('composeWgsl', () => {
  it('inlines includes recursively at the position they appear', () => {
    const a = mod('WGSL_A', 'src/a.ts', 'struct A { x: f32 }');
    const b = mod('WGSL_B', 'src/b.ts', `// head\n${marker('WGSL_A')}\nfn b() {}`, ['WGSL_A']);
    const c = mod('WGSL_C', 'src/c.ts', `${marker('WGSL_B')}\n@compute @workgroup_size(64) fn main() {}`, ['WGSL_B']);
    const byName = new Map([a, b, c].map((m) => [m.name, m]));
    expect(composeWgsl(c, byName)).toBe('// head\nstruct A { x: f32 }\nfn b() {}\n@compute @workgroup_size(64) fn main() {}');
  });

  it('throws on include cycles and unknown includes', () => {
    const a = mod('WGSL_A', 'src/a.ts', marker('WGSL_B'), ['WGSL_B']);
    const b = mod('WGSL_B', 'src/b.ts', marker('WGSL_A'), ['WGSL_A']);
    expect(() => composeWgsl(a, new Map([a, b].map((m) => [m.name, m])))).toThrow(/include cycle/);
    expect(() => composeWgsl(a, new Map([[a.name, a]]))).toThrow(/unknown module WGSL_B/);
  });

  it('composes every real module without leftover include markers', () => {
    const modules = collectWgslModules();
    const byName = new Map(modules.map((m) => [m.name, m]));
    expect(modules.length).toBeGreaterThan(10);
    for (const m of modules) expect(composeWgsl(m, byName), m.name).not.toMatch(/\/\* \$\{WGSL_/);
    expect(composeWgsl(byName.get('WGSL_PUSH')!, byName)).toMatch(/struct\s+\w+/);
  });
});

describe('affectedModules', () => {
  const modules = collectWgslModules();

  it('selects every module when no file is given', () => {
    expect(affectedModules(modules, [])).toHaveLength(modules.length);
  });

  it('selects modules declared in the file plus every transitive includer', () => {
    const picked = affectedModules(modules, ['src/webgpu/wgsl/common.ts']).map((m) => m.name);
    for (const m of modules) {
      if (m.file === 'src/webgpu/wgsl/common.ts' || m.includes.includes('WGSL_STRUCTS')) expect(picked, m.name).toContain(m.name);
    }
    // Every stage shader that a common.ts mutation could break has an entry point to compile.
    expect(affectedModules(modules, ['src/webgpu/wgsl/common.ts']).filter((m) => parseWgsl(m.text).entryPoints.length > 0).length).toBeGreaterThan(5);
  });

  it('stays local for a file whose modules nobody includes', () => {
    const picked = affectedModules(modules, ['src/webgpu/stages/push.ts']).map((m) => m.name);
    expect(picked).toEqual(['WGSL_PUSH']);
  });

  it('accepts Windows separators', () => {
    expect(affectedModules(modules, ['src\\webgpu\\stages\\push.ts']).map((m) => m.name)).toEqual(['WGSL_PUSH']);
  });
});
