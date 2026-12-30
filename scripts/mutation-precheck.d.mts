// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for the exported helpers of `scripts/mutation-precheck.mjs`. */

export type MutationPatch =
  | { ok: true; finalContent: string; diffHash: string }
  | { ok: false; reason: string };

export interface PrecheckMutant {
  id: string;
  status: 'OK' | 'INVALID' | 'SKIPPED';
  reason: string | null;
  excerpt: string | null;
  escalated: boolean;
  diffHash: string | null;
  overlayFile: string | null;
}

export interface PrecheckReport {
  ok: boolean;
  baseline: { typescriptErrors: string[]; wgsl: string; wgslDetail: string | null };
  mutants: PrecheckMutant[];
  timing: { typescriptMs: number; wgslMs: number; totalMs: number };
}

export interface WgslBatchItem {
  id: string;
  file?: string;
  source?: string;
}

export interface WgslBatchResult {
  state: 'ok' | 'unavailable' | 'error';
  detail?: string;
  results: Map<string, { id: string; ok: boolean; errors: Array<{ module: string; stage: string; message: string }> }>;
}

export interface PrecheckOptions {
  root?: string;
  reference?: boolean;
  checks?: readonly ('snippet' | 'typescript' | 'wgsl')[];
  overlayDir?: string | null;
  runWgslBatchImpl?: (root: string, items: WgslBatchItem[]) => WgslBatchResult;
}

export interface SpecPrecheckInput {
  specPath?: string | null;
  mutants: readonly unknown[];
}

export interface MultiPrecheckReport {
  ok: boolean;
  specs: Array<{ specPath?: string; ok: boolean; mutants: PrecheckMutant[] }>;
  baseline: { typescriptErrors: string[]; wgsl: string; wgslDetail: string | null };
  timing: { typescriptMs: number; wgslMs: number; totalMs: number };
}

export function buildMutatedFileContent(rawFileContent: string, originalSnippet: string, mutatedSnippet: string): MutationPatch;
export interface QuarantineRule {
  id: string;
  pattern: RegExp;
  owner: string;
  reason: string;
}

export interface MutationPrecheckConfig {
  quarantinedSnippets: readonly QuarantineRule[];
  quarantineAllowlist: Readonly<Record<string, readonly string[]>>;
}

export const CONFIG: MutationPrecheckConfig;
export function validateSpec(mutants: readonly unknown[], options?: { phaseId?: string | null; config?: MutationPrecheckConfig }): string[];
export function phaseIdFromSpec(specPath: string): string | null;
export function isUnder(file: unknown, dir: string): boolean;
export function maskWgslLiterals(dts: string): string;
export function testReadsTarget(testSource: string, targetFile: string): boolean;
export function precheckSpec(mutants: readonly unknown[], options?: PrecheckOptions): PrecheckReport;
export function precheckSpecs(specInputs: readonly (SpecPrecheckInput | readonly unknown[])[], options?: PrecheckOptions): MultiPrecheckReport;
