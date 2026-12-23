// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/format.ts — Zero-import leaf formatting helpers shared by UI modules.
 * @scope Owns `formatAcFrequencyLabel`.
 * @anti-scope Must never import any other module and must never touch DOM, simulation, or WebGPU state.
 * @invariants
 * - THE ui/format module SHALL format AC frequencies below `0.1 Hz` with three decimals (`0.005 Hz`) and otherwise two decimals (`0.25 Hz`).
 * @see ../../docs/UI-UX-SPEC.md
 */

export function formatAcFrequencyLabel(freq: number): string {
  return freq < 0.1 ? `${freq.toFixed(3)} Hz` : `${freq.toFixed(2)} Hz`;
}
