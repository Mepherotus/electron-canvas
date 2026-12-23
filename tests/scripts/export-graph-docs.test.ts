/**
 * @module tests/scripts/export-graph-docs.test.ts — Tests for the generated knowledge-graph indexes (`npm run graph:docs`).
 * @scope Verifies WGSL module discovery and composition, the composed storage-buffer ceiling, WGSL declaration parsing, DOM id parsing, module-header parsing with Markdown ADR links, and that the lesson index covers every shipped preset.
 * @anti-scope Does not assert the byte content of `docs/generated/*.md`; the pre-commit hook regenerates those files.
 * @invariants
 * - THE graph-docs tests SHALL fail if any composed WGSL module exceeds 8 storage buffers (ADR-0020 mobile ceiling).
 */

import { describe, expect, it } from 'vitest';
import { collectWgslModules, parseWgsl } from '../../scripts/export-wgsl-index.js';
import { parseDomIds, parseModuleHeader, renderContractsIndex, renderLessonIndex } from '../../scripts/export-graph-docs.js';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';

describe('WGSL index', () => {
  const modules = collectWgslModules();
  const byName = new Map(modules.map((m) => [m.name, m]));

  it('discovers the embedded WGSL modules and their ${WGSL_*} composition', () => {
    expect(byName.has('WGSL_PUSH')).toBe(true);
    expect(byName.has('WGSL_STRUCTS')).toBe(true);
    expect(byName.get('WGSL_PUSH')!.includes).toContain('WGSL_STRUCTS');
    expect(parseWgsl(byName.get('WGSL_PUSH')!.text).entryPoints.join(' ')).toContain('pushElectrons');
  });

  it('keeps every composed compute module within 8 storage buffers', () => {
    const composed = (name: string, seen = new Set<string>()): string => {
      const m = byName.get(name);
      if (!m || seen.has(name)) return '';
      seen.add(name);
      return [m.text, ...m.includes.map((i) => composed(i, seen))].join('\n');
    };
    for (const m of modules) {
      const storage = parseWgsl(composed(m.name)).bindings.filter((b) => b.addressSpace.startsWith('storage')).length;
      expect(storage, `${m.name} composed storage buffers`).toBeLessThanOrEqual(8);
    }
  });

  it('parses entry points, bindings, structs, constants and workgroup memory', () => {
    const s = parseWgsl(`
      struct P {
        pos: vec2<f32>, // offset 0, size 8
        vel: vec2<f32>, // offset 8, size 8
      };
      @group(1) @binding(2) var<storage, read_write> parts: array<P>;
      const MAX_SPEED: f32 = 3.4;
      var<workgroup> tile: array<f32, 64>;
      fn helper(x: f32) -> f32 { return x; }
      @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3<u32>) {}
    `);
    expect(s.entryPoints).toEqual(['`main` — `@compute @workgroup_size(64)`']);
    expect(s.bindings).toEqual([{ group: 1, binding: 2, addressSpace: 'storage,read_write', name: 'parts', type: 'array<P>' }]);
    expect(s.structs[0].fields).toHaveLength(2);
    expect(s.constants).toEqual(['`MAX_SPEED: f32 = 3.4`']);
    expect(s.workgroupVars).toEqual(['`tile: array<f32, 64>`']);
    expect(s.functions).toEqual(['helper']);
  });
});

describe('DOM and lesson indexes', () => {
  it('groups element ids under their nearest identified ancestor', () => {
    const nodes = parseDomIds('<header id="top"><button id="run" aria-label="Run simulation">Run</button><input id="v" type="range"></header><div id="x"></div>');
    expect(nodes.map((n) => [n.id, n.container])).toEqual([
      ['top', '(document)'],
      ['run', 'top'],
      ['v', 'top'],
      ['x', '(document)'],
    ]);
    expect(nodes[1].label).toBe('Run simulation');
    expect(nodes[2].tag).toBe('input[type=range]');
  });

  it('parses module headers and links cited ADRs as Markdown so Graphify gets cross-document edges', () => {
    const header = parseModuleHeader('/x/src/sim/demo.ts', [
      '/**',
      ' * @module src/sim/demo.ts — Demo module.',
      ' * @scope Owns `demo`.',
      ' * @invariants',
      ' * - THE demo module SHALL demo.',
      ' * @see ../../docs/adr/0001-demo.md',
      ' */',
    ].join('\n'));
    expect(header?.module).toBe('Demo module.');
    expect(header?.sections.map((s) => s.tag)).toEqual(['scope', 'invariants', 'see']);
    expect(renderContractsIndex()).toMatch(/\*\*See:\*\* \[docs\/adr\/[^\]]+\.md\]\(\.\.\/adr\//);
  });

  it('parses a module header preceded by a shebang and leading SPDX line', () => {
    const header = parseModuleHeader('/x/scripts/demo.ts', [
      '#!/usr/bin/env tsx',
      '// SPDX-License-Identifier: AGPL-3.0-only',
      '/**',
      ' * @module scripts/demo.ts — Demo module.',
      ' * @scope Owns `demo`.',
      ' * @invariants',
      ' * - THE demo module SHALL demo.',
      ' */',
    ].join('\n'));
    expect(header?.module).toBe('Demo module.');
    expect(header?.sections.map((s) => s.tag)).toEqual(['scope', 'invariants']);
  });

  it('lists every shipped preset in the lesson index', () => {
    const md = renderLessonIndex();
    for (const p of STAGE1_EXPERIMENTS) expect(md).toContain(`## Lesson \`${p.id}\``);
  });
});
