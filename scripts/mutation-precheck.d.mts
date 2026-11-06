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

export interface PrecheckOptions {
  root?: string;
  reference?: boolean;
  checks?: readonly ('snippet' | 'typescript' | 'wgsl')[];
  overlayDir?: string | null;
}

export function buildMutatedFileContent(rawFileContent: string, originalSnippet: string, mutatedSnippet: string): MutationPatch;
export function validateSpec(mutants: readonly unknown[]): string[];
export function isUnder(file: unknown, dir: string): boolean;
export function maskWgslLiterals(dts: string): string;
export function testReadsTarget(testSource: string, targetFile: string): boolean;
export function precheckSpec(mutants: readonly unknown[], options?: PrecheckOptions): PrecheckReport;
