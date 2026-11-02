/**
 * @module feasibility/materialOverrides.ts — Scoped, temporary overrides of the global `MATERIALS` table for feasibility runs.
 * @scope Owns `MaterialOverrides` and `withMaterialOverrides`.
 * @anti-scope Must never leave `MATERIALS` modified after the wrapped call returns or throws.
 * @invariants
 * - WHEN `withMaterialOverrides(o, fn)` returns or throws, THE materialOverrides module SHALL restore every overridden `MATERIALS` field to its previous value in a `finally` block.
 */

import { MaterialCode, type Material, MATERIALS } from '../src/sim/materials.js';

export type MaterialOverrides = Partial<
  Record<keyof typeof MaterialCode, Partial<Omit<Material, 'code'>>>
>;

/**
 * Temporarily overrides properties in MATERIALS for the duration of fn(),
 * restoring previous values in a finally block even if fn throws.
 */
export function withMaterialOverrides<T>(o: MaterialOverrides, fn: () => T): T {
  const restorations: Array<{
    code: MaterialCode;
    field: keyof Omit<Material, 'code'>;
    oldValue: unknown;
  }> = [];

  try {
    for (const [matKey, props] of Object.entries(o)) {
      if (!props) continue;
      const codeVal = MaterialCode[matKey as keyof typeof MaterialCode];
      const targetCode: MaterialCode | undefined =
        typeof codeVal === 'number'
          ? codeVal
          : !isNaN(Number(matKey)) && Number(matKey) in MATERIALS
            ? (Number(matKey) as MaterialCode)
            : undefined;

      if (targetCode === undefined || !(targetCode in MATERIALS)) {
        continue;
      }

      const mat = MATERIALS[targetCode];
      for (const [field, value] of Object.entries(props)) {
        if (field === 'code' || value === undefined) continue;
        const propKey = field as keyof Omit<Material, 'code'>;
        restorations.push({
          code: targetCode,
          field: propKey,
          oldValue: mat[propKey],
        });
        (mat as unknown as Record<string, unknown>)[propKey] = value;
      }
    }

    return fn();
  } finally {
    for (let i = restorations.length - 1; i >= 0; i--) {
      const { code, field, oldValue } = restorations[i];
      (MATERIALS[code] as unknown as Record<string, unknown>)[field] = oldValue;
    }
  }
}
