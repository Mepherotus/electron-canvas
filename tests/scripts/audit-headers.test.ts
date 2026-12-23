import { describe, expect, it } from 'vitest';
import { auditHeaderSource, auditHeaders } from '../../scripts/audit-headers.js';

const codes = (file: string, src: string): string[] => auditHeaderSource(file, src, () => true).map((f) => f.code);

describe('audit-headers', () => {
  it('accepts a well-formed header', () => {
    const src = [
      '// SPDX-License-Identifier: AGPL-3.0-only',
      '/**',
      ' * @module src/x.ts — Does x.',
      ' * @scope Owns `doX`.',
      ' * @anti-scope Must never do y.',
      ' * @invariants',
      ' * - THE x module SHALL do x.',
      ' * @see ../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md',
      ' */',
      'export function doX(): void {}',
    ].join('\n');
    expect(codes('src/x.ts', src)).toEqual([]);
  });

  it('flags the format errors that break the generated contracts index', () => {
    const src = [
      '// SPDX-License-Identifier: AGPL-3.0-only',
      '/**',
      ' * @module src/other.ts - Does x.',
      ' * @scope Owns `gone`.',
      ' * @invariants',
      ' * - THE x module SHALL do x when',
      ' *   wrapped onto a second line.',
      ' * - It does y.',
      ' * @see a.md b.md',
      ' */',
    ].join('\n');
    expect(codes('src/x.ts', src).sort()).toEqual(
      ['INVARIANT-CONTINUATION', 'INVARIANT-NOT-EARS', 'MISSING-TAG', 'MODULE-FORMAT', 'SCOPE-SYMBOL-MISSING', 'SEE-MULTI'].sort(),
    );
  });

  it('flags missing headers', () => {
    expect(codes('src/x.ts', 'export const a = 1;\n')).toEqual(['NO-HEADER']);
  });

  it('requires the leading AGPL-3.0-only SPDX line', () => {
    const header = [
      '/**',
      ' * @module src/x.ts — Does x.',
      ' * @scope Owns `doX`.',
      ' * @anti-scope Must never do y.',
      ' * @invariants',
      ' * - THE x module SHALL do x.',
      ' */',
      'export function doX(): void {}',
    ].join('\n');
    expect(codes('src/x.ts', header)).toEqual(['MISSING-SPDX']);
    expect(codes('src/x.ts', header.replace('/**', '// SPDX-License-Identifier: MIT\n/**'))).toEqual(['INVALID-SPDX']);
    const shebang = ['#!/usr/bin/env node', '// SPDX-License-Identifier: AGPL-3.0-only', header].join('\n');
    expect(codes('src/x.ts', shebang)).toEqual([]);
  });

  it('finds no header errors in the repository', () => {
    expect(auditHeaders().filter((f) => f.level === 'error')).toEqual([]);
  });
});
