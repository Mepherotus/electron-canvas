/** Type declarations for the exported, side-effect-free helpers of `scripts/mutation-runner.mjs`. */

export type MutantStatus = 'INVALID' | 'SURVIVED' | 'KILLED';

export type MutationPatch =
  | { ok: true; finalContent: string; diffHash: string }
  | { ok: false; reason: string };

export interface VitestRunResult {
  code: number | null;
  timedOut: boolean;
  stdout?: string;
  stderr: string;
  json: { success?: boolean } | null;
  failureMessages: string[];
  fileMessages: string[];
  gpuSignals: Set<string>;
}

export interface Classification {
  status: MutantStatus;
  reason: string;
  excerpt?: string;
  failingAssertion?: string;
}

export function buildMutatedFileContent(rawFileContent: string, originalSnippet: string, mutatedSnippet: string): MutationPatch;
export function classify(res: VitestRunResult, control: Pick<VitestRunResult, 'gpuSignals'>): Classification;
export function validateSpec(mutants: readonly unknown[]): string[];
export function isUnder(file: unknown, dir: string): boolean;
export const WEBGPU_ERROR_PATTERNS: readonly RegExp[];
