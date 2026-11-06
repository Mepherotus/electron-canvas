/**
 * @module tests/gpu/wgsl-check.test.ts — Headless Dawn tests for `checkWgsl` and `checkWgslBatch` in `scripts/wgsl-check.ts`, the shader gate the mutation runner uses to classify WGSL-breaking mutants INVALID.
 * @scope Exercises `checkWgslBatch` on one device. Compiles every real embedded WGSL module and requires zero errors; feeds synthetic modules that fail Tint compilation and compute-pipeline creation (workgroup size above the 256-invocation ceiling) and requires each to be reported with its stage.
 * @anti-scope Must never modify `src/`; synthetic modules are passed in memory.
 * @invariants
 * - THE tests SHALL fail if one batch item's error leaks into another item's result.
 * - THE tests SHALL fail if a syntax error or a workgroup-limit violation in WGSL is not reported as an error, or if the unmodified shaders do not compile.
 * @see ../../scripts/wgsl-check.ts
 * @see ../../docs/adr/0020-mobile-webgpu-baseline-ceilings.md
 */

import { describe, expect, it } from 'vitest';
import type { WgslModule } from '../../scripts/export-wgsl-index.js';
import { checkWgsl, checkWgslBatch } from '../../scripts/wgsl-check.js';

const mod = (name: string, text: string): WgslModule => ({ name, file: 'src/synthetic.ts', line: 1, text, includes: [] });

describe('checkWgslBatch (Dawn)', () => {
  const good = mod('WGSL_GOOD', '@compute @workgroup_size(1) fn main() { }');

  it('checks each item on one device and reports errors per item, not across items', async () => {
    const batch = await checkWgslBatch(
      [
        { id: 'base' },
        { id: 'broken', file: 'src/synthetic.ts', source: 'export const WGSL_GOOD = `@compute @workgroup_size(1) fn main() { let }`;' },
        { id: 'after', file: 'src/synthetic.ts', source: 'export const WGSL_GOOD = `@compute @workgroup_size(2) fn main() { }`;' },
      ],
      [good],
    );
    if (batch.unavailable) return;
    expect(batch.results.map((r) => [r.id, r.ok])).toEqual([['base', true], ['broken', false], ['after', true]]);
    expect(batch.results[1].errors[0]).toMatchObject({ module: 'WGSL_GOOD', stage: 'compile' });
  });
});

describe('checkWgsl (Dawn)', () => {
  it('compiles every embedded WGSL module of src/webgpu/ without errors', async () => {
    const result = await checkWgsl();
    if (result.unavailable) return; // no adapter on this host: validity unknown, nothing to assert
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.checked).toContain('WGSL_PUSH');
  });

  it('reports a Tint compilation error with its module', async () => {
    const broken = mod('WGSL_BROKEN', '@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3<u32>) { let i = id.q; }');
    const result = await checkWgsl([], [broken]);
    if (result.unavailable) return;
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toMatchObject({ module: 'WGSL_BROKEN', stage: 'compile' });
  });

  it('reports a compute pipeline that exceeds the 256-invocation workgroup ceiling', async () => {
    const tooWide = mod('WGSL_WIDE', '@compute @workgroup_size(512) fn main() {}');
    const result = await checkWgsl([], [tooWide]);
    if (result.unavailable) return;
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.module === 'WGSL_WIDE')).toBe(true);
  });
});
